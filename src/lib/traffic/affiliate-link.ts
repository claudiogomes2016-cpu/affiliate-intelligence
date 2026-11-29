/**
 * Builds the outbound affiliate URL for a visit.
 *
 * ClickBank (https://support.clickbank.com/en/articles/10535262): unique values
 * (one per click) go in `unique_aff_sub1..5`; the non-unique parameters
 * (traffic_type, traffic_source, campaign, ...) are for values shared by many
 * clicks. Putting a unique value in a non-unique parameter gets the data scrubbed.
 * The same click id comes back to us in the sale notification (`uniqueAffSub1`).
 */

const SAFE = /[^A-Za-z0-9_.-]/g;

export function cleanParam(value: string | null | undefined, max = 100): string {
  return (value ?? "").replace(SAFE, "").slice(0, max);
}

export interface OutboundParams {
  clickId: string;
  /** e.g. "google" */
  trafficSource?: string;
  /** e.g. "search" */
  trafficType?: string;
  campaign?: string;
}

export function buildAffiliateUrl(base: string, p: OutboundParams): string {
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new Error("Invalid affiliate link");
  }
  if (url.protocol !== "https:") throw new Error("Affiliate link must use https");
  if (url.username || url.password) throw new Error("Affiliate link must not contain credentials");

  const set = (k: string, v: string) => {
    if (v) url.searchParams.set(k, v);
  };
  set("unique_aff_sub1", cleanParam(p.clickId, 64));
  set("traffic_source", cleanParam(p.trafficSource ?? "google", 50));
  set("traffic_type", cleanParam(p.trafficType ?? "search", 50));
  set("campaign", cleanParam(p.campaign, 50));
  return url.toString();
}
