"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireContext, roleAtLeast } from "@/server/context";
import { parseSeriesText, scoreProduct } from "@/lib/radar/score";
import type { FormState } from "./auth";

const optNum = (max: number) =>
  z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v.replace(",", "."))))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v <= max), "Invalid number");

const schema = z.object({
  name: z.string().trim().min(1, "Enter the product name.").max(200),
  platform: z.enum(["clickbank", "digistore24", "smartadv", "manual"]),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Country must be 2 letters, e.g. US."),
  niche: z.string().trim().max(120),
  commission: optNum(100000),
  searches: optNum(100_000_000),
  cpc: optNum(1000),
  gravity: optNum(10000),
  trend: z.string().trim().max(400),
});

export async function addRadarProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireContext();
  if (!roleAtLeast(ctx.role, "analyst")) return { error: "Your role cannot add products." };
  const p = schema.safeParse(Object.fromEntries(["name", "platform", "country", "niche", "commission", "searches", "cpc", "gravity", "trend"].map((k) => [k, formData.get(k) ?? ""])));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Invalid data." };
  const v = p.data;

  let series: number[] | null;
  try {
    series = parseSeriesText(v.trend);
  } catch {
    return { error: "Trend: use plain numbers separated by commas, oldest first (e.g. 20, 22, 25, 30)." };
  }
  const searches = v.searches === null ? null : Math.round(v.searches);
  const result = scoreProduct({ commissionUsd: v.commission, monthlySearches: searches, cpcUsd: v.cpc, trendSeries: series });
  const hasMarket = searches !== null || v.cpc !== null || series !== null;

  const { error } = await ctx.supabase.from("products").insert({
    workspace_id: ctx.workspace.id,
    platform: v.platform,
    name: v.name,
    niche: v.niche || null,
    countries: [v.country],
    commission_model: "fixed_usd",
    commission_fixed_usd: v.commission,
    monthly_searches: searches,
    cpc_usd: v.cpc,
    gravity: v.gravity,
    trend_series: series,
    market_source: hasMarket ? "manual" : null,
    market_updated_at: hasMarket ? new Date().toISOString() : null,
    score: result.score,
    score_breakdown: { components: result.components, missing: result.missing, maxCpcUsd: result.maxCpcUsd, assumptions: result.assumptions },
    scored_at: new Date().toISOString(),
    source: "manual",
  });
  if (error) return { error: "Could not save the product. Try again." };
  revalidatePath("/product-radar");
  return { message: result.score === null ? "Saved. Add more data (searches, CPC, trend) to get a score." : `Saved. Score ${result.score}/100.` };
}

export async function archiveRadarProduct(formData: FormData): Promise<void> {
  const ctx = await requireContext();
  if (!roleAtLeast(ctx.role, "analyst")) return;
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  await ctx.supabase.from("products").update({ is_active: false }).eq("id", id.data).eq("workspace_id", ctx.workspace.id);
  revalidatePath("/product-radar");
}
