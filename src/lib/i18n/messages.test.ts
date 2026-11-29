import { describe, expect, it } from "vitest";
import { MODULES } from "@/lib/nav";
import { fill, MODULES_PT, parseLocale, TITLES_PT, UI } from "./messages";

describe("interface language", () => {
  it("defaults to Portuguese and only accepts known values", () => {
    expect(parseLocale(undefined)).toBe("pt-BR");
    expect(parseLocale("en")).toBe("en");
    expect(parseLocale("<script>")).toBe("pt-BR");
  });

  it("has a Portuguese title for every module in the menu", () => {
    for (const m of MODULES) expect(TITLES_PT[m.slug], m.slug).toBeTruthy();
  });

  it("translates every module screen that is not live, keeping the same structure", () => {
    for (const m of MODULES.filter((x) => !x.live)) {
      const pt = MODULES_PT[m.slug];
      expect(pt, m.slug).toBeDefined();
      expect(pt!.capabilities.length, `${m.slug} capabilities`).toBe(m.capabilities.length);
      expect(pt!.dependencies.length, `${m.slug} dependencies`).toBe(m.dependencies.length);
      expect(pt!.title).toBe(TITLES_PT[m.slug]);
    }
  });

  it("partly working modules explain what already works", () => {
    for (const m of MODULES.filter((x) => x.partial)) {
      expect(MODULES_PT[m.slug]!.note, `${m.slug} (pt)`).toBeTruthy();
      expect(m.note, `${m.slug} (en)`).toBeTruthy();
    }
  });

  it("both languages define every interface string", () => {
    expect(Object.keys(UI["pt-BR"]).sort()).toEqual(Object.keys(UI.en).sort());
    for (const k of Object.keys(UI.en) as (keyof typeof UI.en)[]) {
      const pt = UI["pt-BR"][k];
      if (typeof pt === "string") expect(pt.length, k).toBeGreaterThan(0);
    }
    expect(fill(UI["pt-BR"].statusPlanned, 4)).toBe("Previsto · Fase 4");
  });
});
