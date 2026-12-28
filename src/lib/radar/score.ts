/**
 * Product Radar maths. Pure functions, no I/O.
 *
 * Honesty rules:
 *  - Anything unknown stays unknown (null). A missing input is never replaced by a guess
 *    unless it is a clearly labelled assumption (conversion rate, reversal rate).
 *  - The score is only computed when at least two independent signals exist, and it
 *    reports which signals were used and which were missing.
 *  - "Hype" describes the SHAPE of search interest. It is not a promise of sales.
 */
import { computeBidCeiling } from "@/lib/metrics/bidding";

export type TrendStage = "forming" | "booming" | "closing" | "over" | "stable" | "unknown";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Cleans a raw series: finite, non-negative numbers only. Returns null if unusable. */
export function parseSeries(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const out = raw.map(Number);
  if (out.length === 0 || out.length > 36 || out.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return out;
}

/** "12, 15; 20 30" -> [12, 15, 20, 30]. Returns null on empty, [] never. Throws on garbage. */
export function parseSeriesText(text: string): number[] | null {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) return null;
  const nums = parts.map((p) => Number(p.replace(",", ".")));
  const ok = parseSeries(nums);
  if (!ok) throw new RangeError("Invalid trend series");
  return ok;
}

interface TrendShape {
  growth: number; // recent / prior (>1 growing)
  level: number; // recent / peak (0..1)
  latest: number; // last point / peak (0..1)
}

function shape(series: number[]): TrendShape | null {
  if (series.length < 6) return null;
  const peak = Math.max(...series);
  if (peak <= 0) return null;
  const recent = avg(series.slice(-3));
  const prior = avg(series.slice(-6, -3));
  const growth = prior === 0 ? (recent > 0 ? 2 : 1) : recent / prior;
  return { growth, level: recent / peak, latest: series[series.length - 1]! / peak };
}

export function trendStage(series: number[] | null): TrendStage {
  const s = series && shape(series);
  if (!s) return "unknown";
  if (s.level < 0.35 && s.growth < 1.1) return "over";
  if (s.growth >= 1.25 && s.latest >= 0.9) return "booming";
  if (s.growth >= 1.15) return "forming";
  if (s.growth <= 0.85) return "closing";
  return "stable";
}

/** 0..100 momentum of search interest, or null with fewer than 6 points. */
export function hypeScore(series: number[] | null): number | null {
  const s = series && shape(series);
  if (!s) return null;
  const momentum = clamp((s.growth - 1) / 0.5, -1, 1);
  return Math.round(100 * (0.55 * ((momentum + 1) / 2) + 0.45 * s.level));
}

export interface RadarInput {
  commissionUsd: number | null;
  monthlySearches: number | null;
  cpcUsd: number | null;
  trendSeries: number[] | null;
}

export interface ScoreAssumptions {
  conversionRate: number;
  reversalRate: number;
  marginShare: number;
}

export const DEFAULT_ASSUMPTIONS: ScoreAssumptions = { conversionRate: 0.015, reversalRate: 0.15, marginShare: 0.3 };

export interface ScoreComponent {
  key: "demand" | "trend" | "economics" | "commission";
  score: number;
  weight: number;
  note: string;
}

export interface RadarScore {
  score: number | null;
  components: ScoreComponent[];
  missing: string[];
  /** Highest CPC we could pay and still keep the target margin (assumption-based). */
  maxCpcUsd: number | null;
  assumptions: ScoreAssumptions;
}

const WEIGHTS = { demand: 30, trend: 25, economics: 30, commission: 15 } as const;

export function scoreProduct(input: RadarInput, assumptions: ScoreAssumptions = DEFAULT_ASSUMPTIONS): RadarScore {
  const comps: ScoreComponent[] = [];
  const missing: string[] = [];
  let maxCpc: number | null = null;

  if (input.monthlySearches != null) {
    const s = clamp(Math.log10(Math.max(input.monthlySearches, 1) / 100) / Math.log10(200), 0, 1);
    comps.push({ key: "demand", score: Math.round(s * 100), weight: WEIGHTS.demand, note: `${input.monthlySearches} searches/month` });
  } else missing.push("monthly_searches");

  const hype = hypeScore(input.trendSeries);
  if (hype != null) comps.push({ key: "trend", score: hype, weight: WEIGHTS.trend, note: `stage: ${trendStage(input.trendSeries)}` });
  else missing.push("trend_series");

  if (input.commissionUsd != null && input.commissionUsd > 0) {
    const c = clamp((input.commissionUsd - 10) / 90, 0, 1);
    comps.push({ key: "commission", score: Math.round(c * 100), weight: WEIGHTS.commission, note: `US$ ${input.commissionUsd.toFixed(2)} per sale` });
    const ceiling = computeBidCeiling({
      commissionUsd: input.commissionUsd,
      conversionRate: assumptions.conversionRate,
      targetMarginUsd: input.commissionUsd * assumptions.marginShare,
      expectedReversalRate: assumptions.reversalRate,
    });
    maxCpc = ceiling.viable ? ceiling.maxCpcUsd : 0;
    if (input.cpcUsd != null && input.cpcUsd > 0) {
      const ratio = maxCpc / input.cpcUsd;
      comps.push({
        key: "economics",
        score: Math.round(clamp((ratio - 0.5) / 1.5, 0, 1) * 100),
        weight: WEIGHTS.economics,
        note: `max CPC US$ ${maxCpc.toFixed(2)} vs market CPC US$ ${input.cpcUsd.toFixed(2)}`,
      });
    } else missing.push("cpc_usd");
  } else {
    missing.push("commission");
    if (input.cpcUsd == null) missing.push("cpc_usd");
  }

  if (comps.length < 2) return { score: null, components: comps, missing, maxCpcUsd: maxCpc, assumptions };
  const totalWeight = comps.reduce((a, c) => a + c.weight, 0);
  const score = Math.round(comps.reduce((a, c) => a + c.score * c.weight, 0) / totalWeight);
  return { score, components: comps, missing, maxCpcUsd: maxCpc, assumptions };
}

const RISKY: Array<{ flag: string; re: RegExp }> = [
  { flag: "health", re: /\b(supplement|weight[\s-]?loss|diet|keto|fat[\s-]?burn|cure|detox|testosterone|memory pill|emagrec|suplemento)/i },
  { flag: "money", re: /\b(make money|get rich|passive income|trading|forex|crypto|bitcoin|betting|casino|renda extra|ganhar dinheiro)/i },
  { flag: "dating", re: /\b(dating|hookup|seduc|ex[\s-]?back)/i },
  { flag: "finance", re: /\b(loan|credit repair|insurance|debt|mortgage)/i },
  { flag: "legal", re: /\b(legal advice|lawsuit|immigration|visa)/i },
];

/** Niches where Google Ads policy or reviews tend to cause rejections. A hint, not a verdict. */
export function riskFlags(...texts: Array<string | null | undefined>): string[] {
  const t = texts.filter(Boolean).join(" ");
  return RISKY.filter((r) => r.re.test(t)).map((r) => r.flag);
}
