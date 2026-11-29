import { describe, expect, it } from "vitest";
import { landingContentSchema, paragraphs } from "./content";

describe("landing content", () => {
  const ok = { headline: "An honest look at X", product_name: "X", sections: [{ title: "What it is", body: "Text." }] };
  it("accepts valid content and fills the default button label", () => {
    expect(landingContentSchema.parse(ok).cta_label).toBe("Visit the official page");
  });
  it("rejects empty or oversized content", () => {
    expect(landingContentSchema.safeParse({ ...ok, sections: [] }).success).toBe(false);
    expect(landingContentSchema.safeParse({ ...ok, headline: "x" }).success).toBe(false);
    expect(landingContentSchema.safeParse({ ...ok, sections: [{ title: "t", body: "b".repeat(4001) }] }).success).toBe(false);
  });
  it("splits paragraphs on blank lines", () => {
    expect(paragraphs("One\nstill one.\n\nTwo.\n\n\n  \nThree.")).toEqual(["One still one.", "Two.", "Three."]);
  });
});
