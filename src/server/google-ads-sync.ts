import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fetchUsdBrl } from "@/lib/fx";
import { fetchAccessToken, GoogleAdsConfigError, parseServiceAccount } from "@/integrations/google-ads/service-account";
import {
  DEFAULT_API_VERSION,
  digitsOnly,
  isCustomerId,
  listClientAccounts,
  GoogleAdsError,
  type ClientAccount,
} from "@/integrations/google-ads/client";
import { syncAccounts, syncRange, SyncConfigError, type FxRate, type SyncSummary } from "@/integrations/google-ads/metrics";
import { safeErrorMessage } from "@/lib/safe-error";

export interface WorkspaceSyncResult extends SyncSummary {
  error?: string;
}

async function loadRates(): Promise<FxRate[]> {
  const db = createSupabaseAdminClient();
  const read = async () => {
    const { data, error } = await db
      .from("fx_rates")
      .select("rate_date, rate")
      .eq("base", "USD")
      .eq("quote", "BRL")
      .order("rate_date", { ascending: false })
      .limit(400);
    if (error) throw new Error("Could not read exchange rates.");
    return (data ?? []).map((r) => ({ date: String(r.rate_date), rate: Number(r.rate) }));
  };
  const rates = await read();
  if (rates.length > 0) return rates;
  // First run before the daily FX job: fetch today's reference rate instead of failing.
  const row = await fetchUsdBrl();
  await db.from("fx_rates").upsert({ ...row, fetched_at: new Date().toISOString() }, { onConflict: "rate_date,base,quote" });
  return read();
}

const empty = (error: string): WorkspaceSyncResult => ({ accounts: [], totalRows: 0, errors: 1, error });

/** Reads the last `days` days of results of every active account under the workspace's manager account. */
export async function syncWorkspace(workspaceId: string, days: number): Promise<WorkspaceSyncResult> {
  const db = createSupabaseAdminClient();
  try {
    const [{ data: secret }, { data: conn }] = await Promise.all([
      db.from("integration_secrets").select("value").eq("workspace_id", workspaceId).eq("platform", "google_ads").eq("name", "google_service_account").maybeSingle(),
      db.from("platform_connections").select("account_label").eq("workspace_id", workspaceId).eq("platform", "google_ads").maybeSingle(),
    ]);
    if (!secret) return empty("No Google key saved yet.");
    const managerId = digitsOnly(conn?.account_label ?? "");
    if (!isCustomerId(managerId)) return empty("Save the 10-digit manager account id first.");

    const accessToken = await fetchAccessToken(parseServiceAccount(secret.value));
    const auth = { accessToken, loginCustomerId: managerId, developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim() || undefined };
    const version = process.env.GOOGLE_ADS_API_VERSION?.trim() || DEFAULT_API_VERSION;
    const accounts: ClientAccount[] = await listClientAccounts(auth, version);
    const rates = await loadRates();

    const summary = await syncAccounts({
      auth,
      accounts,
      range: syncRange(days),
      rates,
      version,
      ingest: async (account, rows) => {
        const { error } = await db.rpc("ingest_google_ads_metrics", {
          p_workspace: workspaceId,
          p_account: { customer_id: digitsOnly(account.id), name: account.name, currency: account.currency, status: account.status },
          p_rows: rows,
        });
        if (error) throw new SyncConfigError("Could not store the results in the database.");
      },
    });

    const firstError = summary.accounts.find((a) => a.error && !a.error.endsWith("skipped."))?.error ?? null;
    await db
      .from("platform_connections")
      .update({
        status: firstError ? "error" : "connected",
        last_error: firstError,
        last_sync_at: new Date().toISOString(),
        ...(firstError ? {} : { verified_at: new Date().toISOString() }),
      })
      .eq("workspace_id", workspaceId)
      .eq("platform", "google_ads");
    return summary;
  } catch (e) {
    const message =
      e instanceof GoogleAdsError || e instanceof SyncConfigError || e instanceof GoogleAdsConfigError
        ? e.message
        : safeErrorMessage(e, "google-ads-sync");
    await db
      .from("platform_connections")
      .update({ status: "error", last_error: message, last_sync_at: new Date().toISOString() })
      .eq("workspace_id", workspaceId)
      .eq("platform", "google_ads");
    return empty(message);
  }
}
