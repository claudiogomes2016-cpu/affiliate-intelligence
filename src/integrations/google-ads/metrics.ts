/**
 * Daily campaign results from Google Ads -> rows for daily_metrics (cost in USD).
 * Read-only: nothing here changes an ad account.
 */
import { z } from "zod";
import { digitsOnly, searchAll, GoogleAdsError, type AdsAuth, type ClientAccount } from "./client";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface DateRange {
  from: string;
  to: string;
}

/** Last `days` days including today (UTC dates; Google clamps to the account's own calendar). */
export function syncRange(days: number, now: Date = new Date()): DateRange {
  const n = Math.min(Math.max(Math.floor(days), 1), 90);
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const from = new Date(to.getTime() - (n - 1) * 86_400_000);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

/**
 * One row per campaign x day x device. Removed campaigns are included on purpose:
 * money already spent on them is real cost.
 */
export function campaignMetricsQuery(range: DateRange): string {
  if (!ISO_DATE.test(range.from) || !ISO_DATE.test(range.to)) throw new RangeError("Invalid date range");
  return (
    "SELECT campaign.id, campaign.name, campaign.status, segments.date, segments.device, " +
    "metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions " +
    `FROM campaign WHERE segments.date BETWEEN '${range.from}' AND '${range.to}'`
  );
}

const num = z.coerce.number().finite().nonnegative().default(0);

const resultSchema = z.object({
  campaign: z.object({ id: z.coerce.string().regex(/^\d+$/), name: z.string().default(""), status: z.string().default("UNKNOWN") }),
  segments: z.object({ date: z.string().regex(ISO_DATE), device: z.string().default("UNKNOWN") }),
  metrics: z
    .object({ impressions: num, clicks: num, costMicros: num, conversions: num })
    .default({ impressions: 0, clicks: 0, costMicros: 0, conversions: 0 }),
});

export type DeviceKind = "mobile" | "desktop" | "tablet" | "other" | "unknown";

export function mapDevice(d: string): DeviceKind {
  switch (d) {
    case "MOBILE":
      return "mobile";
    case "DESKTOP":
      return "desktop";
    case "TABLET":
      return "tablet";
    case "CONNECTED_TV":
    case "OTHER":
      return "other";
    default:
      return "unknown";
  }
}

export interface FxRate {
  /** YYYY-MM-DD */
  date: string;
  /** Units of local currency per 1 USD (today: BRL per USD). */
  rate: number;
}

export class SyncConfigError extends Error {}

/** Latest rate on or before the day (weekends use Friday's); before the first rate we use the first one. */
export function pickRate(date: string, rates: FxRate[]): number {
  const sorted = [...rates].filter((r) => r.rate > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) throw new SyncConfigError("No USD/BRL exchange rate is stored yet.");
  let chosen = sorted[0]!;
  for (const r of sorted) {
    if (r.date <= date) chosen = r;
    else break;
  }
  return chosen.rate;
}

export function toUsd(amount: number, currency: string, date: string, rates: FxRate[]): { usd: number; rate: number } {
  if (currency === "USD") return { usd: amount, rate: 1 };
  if (currency !== "BRL") throw new SyncConfigError(`Accounts in ${currency} are not supported yet (only USD and BRL).`);
  const rate = pickRate(date, rates);
  return { usd: Math.round((amount / rate) * 10_000) / 10_000, rate };
}

export interface IngestRow {
  campaign_id: string;
  campaign_name: string;
  campaign_status: string;
  date: string;
  device: DeviceKind;
  impressions: number;
  clicks: number;
  conversions: number;
  cost_local: number;
  currency: string;
  fx_rate: number;
  cost_usd: number;
}

export function toIngestRows(results: unknown[], currency: string, rates: FxRate[]): IngestRow[] {
  return results.map((raw) => {
    const parsed = resultSchema.safeParse(raw);
    if (!parsed.success) throw new GoogleAdsError("Google Ads returned results in an unexpected format.", "BAD_RESULT", 0);
    const { campaign, segments, metrics } = parsed.data;
    const costLocal = Math.round(metrics.costMicros) / 1_000_000;
    const { usd, rate } = toUsd(costLocal, currency, segments.date, rates);
    return {
      campaign_id: campaign.id,
      campaign_name: campaign.name,
      campaign_status: campaign.status,
      date: segments.date,
      device: mapDevice(segments.device),
      impressions: Math.round(metrics.impressions),
      clicks: Math.round(metrics.clicks),
      conversions: metrics.conversions,
      cost_local: costLocal,
      currency,
      fx_rate: rate,
      cost_usd: usd,
    };
  });
}

export interface AccountOutcome {
  id: string;
  name: string;
  currency: string;
  status: string;
  synced: boolean;
  rows: number;
  error?: string;
}

export interface SyncSummary {
  accounts: AccountOutcome[];
  totalRows: number;
  errors: number;
}

export interface SyncParams {
  auth: AdsAuth;
  accounts: ClientAccount[];
  range: DateRange;
  rates: FxRate[];
  version?: string;
  fetchImpl?: typeof fetch;
  /** Persists one account's rows (the database function). Must be idempotent. */
  ingest: (account: ClientAccount, rows: IngestRow[]) => Promise<void>;
}

function safeMessage(e: unknown): string {
  if (e instanceof GoogleAdsError || e instanceof SyncConfigError) return e.message;
  return "Unexpected error while syncing this account.";
}

/** Reads every active client account and stores its results. One account failing never stops the others. */
export async function syncAccounts(p: SyncParams): Promise<SyncSummary> {
  const query = campaignMetricsQuery(p.range);
  const outcomes: AccountOutcome[] = [];
  for (const account of p.accounts) {
    const base = { id: digitsOnly(account.id), name: account.name, currency: account.currency, status: account.status };
    if (account.isManager || account.status !== "ENABLED") {
      outcomes.push({ ...base, synced: false, rows: 0, error: account.isManager ? undefined : `Account is ${account.status.toLowerCase()}; skipped.` });
      continue;
    }
    try {
      const results = await searchAll<unknown>(p.auth, account.id, query, p.version, p.fetchImpl);
      const rows = toIngestRows(results, account.currency, p.rates);
      await p.ingest(account, rows);
      outcomes.push({ ...base, synced: true, rows: rows.length });
    } catch (e) {
      outcomes.push({ ...base, synced: false, rows: 0, error: safeMessage(e) });
    }
  }
  return {
    accounts: outcomes,
    totalRows: outcomes.reduce((s, o) => s + o.rows, 0),
    errors: outcomes.filter((o) => o.error && !o.error.endsWith("skipped.")).length,
  };
}
