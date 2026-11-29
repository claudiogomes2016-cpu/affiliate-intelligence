import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncWorkspace } from "@/server/google-ads-sync";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Daily job (Vercel Cron): reads the last 7 days of Google Ads results for every connected workspace. */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("integration_secrets")
    .select("workspace_id")
    .eq("platform", "google_ads")
    .eq("name", "google_service_account");
  if (error) return NextResponse.json({ ok: false, error: "could_not_list_workspaces" }, { status: 500 });

  const results = [];
  for (const { workspace_id } of data ?? []) {
    const r = await syncWorkspace(String(workspace_id), 7);
    results.push({ accounts: r.accounts.length, rows: r.totalRows, errors: r.errors });
  }
  return NextResponse.json({ ok: results.every((r) => r.errors === 0), workspaces: results });
}
