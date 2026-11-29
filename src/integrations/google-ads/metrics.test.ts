import { describe, expect, it } from "vitest";
import { campaignMetricsQuery, mapDevice, pickRate, syncAccounts, syncRange, toIngestRows, toUsd, type FxRate, type IngestRow } from "./metrics";
import type { ClientAccount } from "./client";

const RATES: FxRate[] = [
  { date: "2026-11-24", rate: 5.4 },
  { date: "2026-11-27", rate: 5.5 },
];

describe("sync range and query", () => {
  it("covers the last N days inclusive and is bounded", () => {
    const now = new Date("2026-11-29T12:00:00Z");
    expect(syncRange(7, now)).toEqual({ from: "2026-11-23", to: "2026-11-29" });
    expect(syncRange(1, now)).toEqual({ from: "2026-11-29", to: "2026-11-29" });
    expect(syncRange(9999, now).from).toBe("2026-09-01");
    expect(syncRange(0, now).from).toBe("2026-11-29");
  });
  it("builds a campaign x day x device query that keeps removed campaigns", () => {
    const q = campaignMetricsQuery({ from: "2026-11-01", to: "2026-11-29" });
    expect(q).toContain("FROM campaign WHERE segments.date BETWEEN '2026-11-01' AND '2026-11-29'");
    expect(q).toContain("metrics.cost_micros");
    expect(q).not.toContain("REMOVED");
  });
  it("refuses a malformed date (no query injection)", () => {
    expect(() => campaignMetricsQuery({ from: "2026-11-01' OR 1=1 --", to: "2026-11-29" })).toThrow(RangeError);
  });
});

describe("currency conversion", () => {
  it("uses the latest rate on or before the day, weekends included", () => {
    expect(pickRate("2026-11-24", RATES)).toBe(5.4);
    expect(pickRate("2026-11-26", RATES)).toBe(5.4);
    expect(pickRate("2026-11-28", RATES)).toBe(5.5);
    expect(pickRate("2026-11-29", RATES)).toBe(5.5);
  });
  it("falls back to the first known rate for older days, and refuses to guess with none", () => {
    expect(pickRate("2026-01-01", RATES)).toBe(5.4);
    expect(() => pickRate("2026-11-29", [])).toThrow(/No USD\/BRL/);
  });
  it("converts BRL to USD, leaves USD alone, rejects other currencies", () => {
    expect(toUsd(55, "BRL", "2026-11-28", RATES)).toEqual({ usd: 10, rate: 5.5 });
    expect(toUsd(12.34, "USD", "2026-11-28", RATES)).toEqual({ usd: 12.34, rate: 1 });
    expect(() => toUsd(1, "EUR", "2026-11-28", RATES)).toThrow(/not supported/);
  });
});

describe("result rows", () => {
  const result = (over: Record<string, unknown> = {}) => ({
    campaign: { id: "111", name: "US Search", status: "ENABLED" },
    segments: { date: "2026-11-28", device: "MOBILE" },
    metrics: { impressions: "1200", clicks: "40", costMicros: "27500000", conversions: 1.5 },
    ...over,
  });
  it("converts micros and strings from Google's JSON", () => {
    expect(toIngestRows([result()], "BRL", RATES)[0]).toEqual({
      campaign_id: "111", campaign_name: "US Search", campaign_status: "ENABLED", date: "2026-11-28", device: "mobile",
      impressions: 1200, clicks: 40, conversions: 1.5, cost_local: 27.5, currency: "BRL", fx_rate: 5.5, cost_usd: 5,
    });
  });
  it("treats omitted zero metrics as zero", () => {
    const row = toIngestRows([result({ metrics: {} })], "USD", RATES)[0]!;
    expect([row.impressions, row.clicks, row.cost_usd, row.conversions]).toEqual([0, 0, 0, 0]);
  });
  it("maps devices", () => {
    expect(["MOBILE", "DESKTOP", "TABLET", "CONNECTED_TV", "OTHER", "UNSPECIFIED", "X"].map(mapDevice)).toEqual([
      "mobile", "desktop", "tablet", "other", "other", "unknown", "unknown",
    ]);
  });
  it("rejects results in an unexpected shape without echoing them", () => {
    expect(() => toIngestRows([{ nope: true }], "USD", RATES)).toThrow(/unexpected format/);
  });
});

describe("syncAccounts", () => {
  const account = (over: Partial<ClientAccount> = {}): ClientAccount => ({
    id: "8944664721", name: "Conta 1", currency: "BRL", status: "ENABLED", isManager: false, ...over,
  });
  const page = (results: unknown[], next?: string) => ({ results, ...(next ? { nextPageToken: next } : {}) });
  const row = (id: string) => ({
    campaign: { id, name: `C${id}`, status: "PAUSED" },
    segments: { date: "2026-11-28", device: "DESKTOP" },
    metrics: { impressions: "10", clicks: "2", costMicros: "5500000", conversions: 0 },
  });

  it("follows pages, never sends pageSize, converts and ingests per account", async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      bodies.push(body);
      expect(url).toBe("https://googleads.googleapis.com/v26/customers/8944664721/googleAds:search");
      return new Response(JSON.stringify(body.pageToken ? page([row("2")]) : page([row("1")], "tok2")), { status: 200 });
    }) as unknown as typeof fetch;
    const saved: { id: string; rows: IngestRow[] }[] = [];
    const summary = await syncAccounts({
      auth: { accessToken: "t", loginCustomerId: "5113085247" },
      accounts: [account()],
      range: { from: "2026-11-28", to: "2026-11-29" },
      rates: RATES,
      fetchImpl,
      ingest: async (a, rows) => void saved.push({ id: a.id, rows }),
    });
    expect(bodies.map((b) => Object.keys(b).sort())).toEqual([["query"], ["pageToken", "query"]]);
    expect(summary).toMatchObject({ totalRows: 2, errors: 0 });
    expect(saved[0]!.rows.map((r) => [r.campaign_id, r.cost_usd])).toEqual([["1", 1], ["2", 1]]);
  });

  it("skips managers and inactive accounts, and one failing account does not stop the others", async () => {
    const fetchImpl = (async (url: string) =>
      url.includes("2222222222")
        ? new Response(JSON.stringify({ error: { status: "PERMISSION_DENIED", details: [{ errors: [{ errorCode: { authorizationError: "USER_PERMISSION_DENIED" } }] }] } }), { status: 403 })
        : new Response(JSON.stringify(page([row("9")])), { status: 200 })) as unknown as typeof fetch;
    const saved: string[] = [];
    const summary = await syncAccounts({
      auth: { accessToken: "t", loginCustomerId: "5113085247" },
      accounts: [
        account({ id: "1111111111" }),
        account({ id: "2222222222", name: "Sem acesso" }),
        account({ id: "3333333333", isManager: true }),
        account({ id: "4444444444", status: "SUSPENDED" }),
        account({ id: "5555555555" }),
      ],
      range: { from: "2026-11-28", to: "2026-11-29" },
      rates: RATES,
      fetchImpl,
      ingest: async (a) => void saved.push(a.id),
    });
    expect(saved).toEqual(["1111111111", "5555555555"]);
    expect(summary.errors).toBe(1);
    expect(summary.accounts.find((a) => a.id === "2222222222")!.error).toMatch(/Admin > Access and security/);
    expect(summary.accounts.find((a) => a.id === "4444444444")!.error).toMatch(/suspended; skipped/);
    expect(summary.accounts.find((a) => a.id === "3333333333")).toMatchObject({ synced: false, error: undefined });
  });

  it("reports a currency it cannot convert instead of storing a wrong number", async () => {
    const fetchImpl = (async () => new Response(JSON.stringify(page([row("1")])), { status: 200 })) as unknown as typeof fetch;
    const saved: string[] = [];
    const summary = await syncAccounts({
      auth: { accessToken: "t" }, accounts: [account({ currency: "EUR" })], range: { from: "2026-11-28", to: "2026-11-29" },
      rates: RATES, fetchImpl, ingest: async (a) => void saved.push(a.id),
    });
    expect(saved).toEqual([]);
    expect(summary.accounts[0]!.error).toMatch(/not supported/);
  });
});
