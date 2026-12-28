import type { Metadata } from "next";
import { Radar } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { AddProductForm } from "@/components/radar/AddProductForm";
import { Sparkline } from "@/components/radar/Sparkline";
import { archiveRadarProduct } from "@/server/actions/radar";
import { hypeScore, parseSeries, riskFlags, trendStage } from "@/lib/radar/score";
import { radarText } from "@/lib/radar/text";
import { requireContext, roleAtLeast } from "@/server/context";
import { getLocale } from "@/server/locale";

export const metadata: Metadata = { title: "Product Radar" };

const STAGE_TONE = { forming: "accent", booming: "good", closing: "warning", over: "critical", stable: "neutral", unknown: "neutral" } as const;
const usd = (n: number | null, d = 2) => (n === null ? "—" : `US$ ${n.toFixed(d)}`);

export default async function ProductRadarPage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const [ctx, locale, { stage }] = await Promise.all([requireContext(), getLocale(), searchParams]);
  const t = radarText(locale);
  const canEdit = roleAtLeast(ctx.role, "analyst");

  const { data } = await ctx.supabase
    .from("products")
    .select("id,name,platform,niche,countries,commission_fixed_usd,monthly_searches,cpc_usd,gravity,trend_series,score,score_breakdown")
    .eq("workspace_id", ctx.workspace.id)
    .eq("is_active", true)
    .order("score", { ascending: false, nullsFirst: false })
    .limit(200);

  const rows = (data ?? []).map((p) => {
    const series = parseSeries(p.trend_series);
    const bd = (p.score_breakdown ?? {}) as { missing?: string[]; maxCpcUsd?: number | null };
    return { ...p, series, stage: trendStage(series), hype: hypeScore(series), bd, flags: riskFlags(p.name, p.niche) };
  });
  const shown = stage && stage in t.stages ? rows.filter((r) => r.stage === stage) : rows;

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title={`${t.listTitle} (${shown.length})`} subtitle={t.manualNote}>
            <nav className="mb-4 flex flex-wrap gap-2 text-xs" aria-label={t.filter}>
              {[["", t.allStages], ...Object.entries(t.stages)].map(([k, label]) => (
                <a
                  key={k}
                  href={k ? `?stage=${k}` : "?"}
                  className={`rounded-full border px-3 py-1 ${(stage ?? "") === k ? "border-accent text-accent" : "border-line text-ink-2"}`}
                >
                  {label}
                </a>
              ))}
            </nav>
            {shown.length === 0 ? (
              <EmptyState icon={Radar} title={t.empty}>
                {t.emptyHint}
              </EmptyState>
            ) : (
              <ul className="space-y-3">
                {shown.map((r) => (
                  <li key={r.id} className="rounded-lg border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{r.name}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {r.platform} · {r.countries?.join(", ") || "—"}
                          {r.niche ? ` · ${r.niche}` : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-semibold text-ink">{r.score ?? "—"}</p>
                        <p className="text-[11px] text-muted">{r.score === null ? t.noScore : `${t.score} /100`}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-2">
                      <Badge tone={STAGE_TONE[r.stage]}>{t.stages[r.stage]}</Badge>
                      {r.hype !== null && <span>{t.hype} {r.hype}</span>}
                      {r.series && <span className="text-accent"><Sparkline series={r.series} /></span>}
                      <span>{r.monthly_searches ?? "—"} {t.searchesMonth}</span>
                      <span>{t.marketCpc}: {usd(r.cpc_usd)}</span>
                      <span>{t.maxCpc}: {usd(r.bd.maxCpcUsd ?? null)}</span>
                    </div>
                    {(r.flags.length > 0 || (r.bd.missing?.length ?? 0) > 0) && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        {r.flags.length > 0 && <Badge tone="warning">{t.risk}: {r.flags.join(", ")}</Badge>}
                        {r.flags.length > 0 && <span>{t.riskHint}</span>}
                        {(r.bd.missing?.length ?? 0) > 0 && <span>{t.missing}: {r.bd.missing!.join(", ")}</span>}
                      </div>
                    )}
                    {canEdit && (
                      <form action={archiveRadarProduct} className="mt-3">
                        <input type="hidden" name="id" value={r.id} />
                        <button className="text-xs text-muted underline hover:text-ink">{t.archive}</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-[11px] text-muted">{t.assumptions}</p>
          </Card>
        </div>
        {canEdit && (
          <Card title={t.addTitle}>
            <AddProductForm t={t} />
          </Card>
        )}
      </div>
    </>
  );
}
