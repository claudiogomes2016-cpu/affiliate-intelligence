import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildAffiliateUrl } from "@/lib/traffic/affiliate-link";
import { markOfferClick, recordVisit } from "@/server/traffic";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CLICK_ID = /^[0-9a-f]{32}$/;

const rowSchema = z.object({
  id: z.string().uuid(),
  workspace_id: z.string().uuid(),
  product_id: z.string().uuid().nullable(),
  products: z.object({ affiliate_link: z.string().nullable() }).nullable(),
});

/** Records the click on the offer button, then sends the person to the affiliate link. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUG.test(slug)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { data } = await createSupabaseAdminClient()
    .from("landing_pages")
    .select("id, workspace_id, product_id, products(affiliate_link)")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  const parsed = rowSchema.safeParse(data);
  const link = parsed.success ? parsed.data.products?.affiliate_link : null;
  if (!parsed.success || !link) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const page = parsed.data;

  let clickId = req.nextUrl.searchParams.get("cid") ?? "";
  const known = CLICK_ID.test(clickId) && (await markOfferClick(page.workspace_id, page.id, clickId));
  if (!known) {
    // The button was reached without a recorded visit: keep the click, label it.
    clickId =
      (await recordVisit({
        workspaceId: page.workspace_id,
        landingPageId: page.id,
        productId: page.product_id,
        headers: req.headers,
        query: {},
        forcedBot: { bot: true, reason: "no-visit" },
        offerClicked: true,
      })) ?? "";
  }

  let target: string;
  try {
    target = buildAffiliateUrl(link, { clickId, campaign: slug });
  } catch {
    console.error("[out] invalid affiliate link for page", page.id);
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }
  return NextResponse.redirect(target, { status: 302, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
