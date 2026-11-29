import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { applyRepeatRule, classifyUserAgent, deviceFromUserAgent, type BotVerdict } from "@/lib/traffic/bots";
import { cleanParam } from "@/lib/traffic/affiliate-link";
import { firstIp, hashIp } from "@/lib/traffic/ip";

export interface VisitContext {
  workspaceId: string;
  landingPageId: string;
  productId: string | null;
  headers: Headers;
  query: Record<string, string | string[] | undefined>;
  /** Overrides detection, e.g. an offer click that never had a visit. */
  forcedBot?: BotVerdict;
  offerClicked?: boolean;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function trafficSecret(): string | null {
  return process.env.TRAFFIC_HASH_SALT?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
}

/** Referrer reduced to origin + path: query strings can carry personal data. */
function cleanReferrer(ref: string | null): string | null {
  if (!ref) return null;
  try {
    const u = new URL(ref);
    return `${u.origin}${u.pathname}`.slice(0, 400);
  } catch {
    return null;
  }
}

/**
 * Writes one row to `clicks` and returns its click id (null if storage failed:
 * a tracking problem must never stop a real person from seeing the page).
 */
export async function recordVisit(ctx: VisitContext): Promise<string | null> {
  try {
    const db = createSupabaseAdminClient();
    const ua = ctx.headers.get("user-agent");
    const secret = trafficSecret();
    const ipHash = secret ? hashIp(firstIp(ctx.headers.get("x-forwarded-for")), secret) : null;

    let verdict = ctx.forcedBot ?? classifyUserAgent(ua);
    if (!ctx.forcedBot && ipHash) {
      const since = new Date(Date.now() - 60_000).toISOString();
      const { count } = await db
        .from("clicks")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", ctx.workspaceId)
        .eq("ip_hash", ipHash)
        .gte("created_at", since);
      verdict = applyRepeatRule(verdict, count ?? 0);
    }

    const country = (ctx.headers.get("x-vercel-ip-country") ?? "").toUpperCase();
    const keyword = cleanParam(one(ctx.query.utm_term), 100);
    const { data, error } = await db
      .from("clicks")
      .insert({
        workspace_id: ctx.workspaceId,
        landing_page_id: ctx.landingPageId,
        product_id: ctx.productId,
        gclid: cleanParam(one(ctx.query.gclid), 200) || null,
        utm_source: cleanParam(one(ctx.query.utm_source)) || null,
        utm_medium: cleanParam(one(ctx.query.utm_medium)) || null,
        utm_campaign: cleanParam(one(ctx.query.utm_campaign)) || null,
        utm_term: keyword || null,
        utm_content: cleanParam(one(ctx.query.utm_content)) || null,
        keyword_text: keyword || null,
        country: /^[A-Z]{2}$/.test(country) ? country : null,
        region: cleanParam(ctx.headers.get("x-vercel-ip-country-region"), 20) || null,
        device: deviceFromUserAgent(ua),
        event_type: ctx.offerClicked ? "offer_click" : "visit",
        offer_clicked_at: ctx.offerClicked ? new Date().toISOString() : null,
        ip_hash: ipHash,
        user_agent: ua ? ua.slice(0, 400) : null,
        referrer: cleanReferrer(ctx.headers.get("referer")),
        is_suspected_bot: verdict.bot,
        bot_reason: verdict.reason,
      })
      .select("click_id")
      .single();
    if (error || !data) {
      console.error("[traffic] could not record visit", error?.message);
      return null;
    }
    return String(data.click_id);
  } catch (e) {
    console.error("[traffic] could not record visit", e instanceof Error ? e.name : "error");
    return null;
  }
}

/** Marks the offer click on an existing visit. Returns true when the visit exists. */
export async function markOfferClick(workspaceId: string, landingPageId: string, clickId: string): Promise<boolean> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("clicks")
    .select("id, offer_clicked_at")
    .eq("workspace_id", workspaceId)
    .eq("landing_page_id", landingPageId)
    .eq("click_id", clickId)
    .maybeSingle();
  if (error || !data) return false;
  if (!data.offer_clicked_at) {
    await db.from("clicks").update({ offer_clicked_at: new Date().toISOString() }).eq("id", data.id).is("offer_clicked_at", null);
  }
  return true;
}
