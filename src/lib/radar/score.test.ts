import { describe, expect, it } from "vitest";
import { hypeScore, parseSeriesText, riskFlags, scoreProduct, trendStage } from "./score";

const rising = [10, 10, 11, 12, 20, 30];
const peakThenDrop = [10, 40, 80, 100, 60, 20, 10, 8, 6];

describe("trend", () => {
  it("is unknown with fewer than 6 points", () => {
    expect(trendStage([1, 2, 3])).toBe("unknown");
    expect(hypeScore([1, 2, 3])).toBeNull();
    expect(hypeScore(null)).toBeNull();
  });
  it("detects booming, forming, closing and over", () => {
    expect(trendStage([10, 10, 10, 20, 30, 40])).toBe("booming");
    expect(trendStage([40, 20, 10, 5, 5, 5, 5, 5, 5])).toBe("over");
    expect(trendStage([100, 100, 100, 60, 55, 50])).toBe("closing");
    expect(trendStage([50, 50, 50, 50, 50, 50])).toBe("stable");
    expect(trendStage(peakThenDrop)).toBe("over");
    expect(trendStage([30, 30, 30, 40, 50, 80, 60])).toBe("forming");
  });
  it("hype rises with momentum and stays within 0..100", () => {
    const up = hypeScore(rising)!;
    const down = hypeScore(peakThenDrop)!;
    expect(up).toBeGreaterThan(down);
    for (const v of [up, down, hypeScore([0, 0, 0, 0, 0, 5])!]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
  });
  it("all-zero series is unknown, not a crash", () => {
    expect(trendStage([0, 0, 0, 0, 0, 0])).toBe("unknown");
  });
});

describe("parseSeriesText", () => {
  it("accepts commas, semicolons, spaces and decimal commas", () => {
    expect(parseSeriesText("1, 2;3 4,5")).toEqual([1, 2, 3, 4, 5]);
    expect(parseSeriesText("")).toBeNull();
  });
  it("rejects garbage and negatives", () => {
    expect(() => parseSeriesText("1 abc 3")).toThrow();
    expect(() => parseSeriesText("1 -2 3")).toThrow();
  });
});

describe("scoreProduct", () => {
  it("returns null score with fewer than two signals and lists what is missing", () => {
    const r = scoreProduct({ commissionUsd: null, monthlySearches: 5000, cpcUsd: null, trendSeries: null });
    expect(r.score).toBeNull();
    expect(r.missing).toEqual(expect.arrayContaining(["trend_series", "commission"]));
  });
  it("scores a strong product higher than a weak one", () => {
    const strong = scoreProduct({ commissionUsd: 90, monthlySearches: 20000, cpcUsd: 0.8, trendSeries: rising });
    const weak = scoreProduct({ commissionUsd: 12, monthlySearches: 150, cpcUsd: 6, trendSeries: peakThenDrop });
    expect(strong.score!).toBeGreaterThan(weak.score!);
    expect(strong.components).toHaveLength(4);
  });
  it("computes the max CPC from the assumptions (floored)", () => {
    // 100 x (1-0.15) = 85; margin 30 -> maxCPA 55 -> x1.5% = 0.825 -> floor 0.82
    const r = scoreProduct({ commissionUsd: 100, monthlySearches: 1000, cpcUsd: 1, trendSeries: null });
    expect(r.maxCpcUsd).toBe(0.82);
    expect(r.components.find((c) => c.key === "economics")!.score).toBeLessThan(50);
  });
  it("never divides by a zero CPC", () => {
    const r = scoreProduct({ commissionUsd: 50, monthlySearches: 1000, cpcUsd: 0, trendSeries: null });
    expect(r.components.some((c) => c.key === "economics")).toBe(false);
    expect(r.missing).toContain("cpc_usd");
  });
});

describe("riskFlags", () => {
  it("flags sensitive niches and leaves safe ones alone", () => {
    expect(riskFlags("Keto fat burner", null)).toContain("health");
    expect(riskFlags("Make money online", "")).toContain("money");
    expect(riskFlags("Dog leash training", "pets")).toEqual([]);
  });
});
