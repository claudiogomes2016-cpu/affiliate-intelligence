import { z } from "zod";

/**
 * Content of a pre-sell page (landing_pages.content). Plain text only: the page
 * renderer never injects HTML, so stored content cannot run scripts.
 */
export const landingContentSchema = z.object({
  headline: z.string().trim().min(3).max(140),
  subheadline: z.string().trim().max(300).optional(),
  product_name: z.string().trim().min(1).max(120),
  sections: z
    .array(z.object({ title: z.string().trim().min(1).max(140), body: z.string().trim().min(1).max(4000) }))
    .min(1)
    .max(12),
  cta_label: z.string().trim().min(2).max(60).default("Visit the official page"),
});

export type LandingContent = z.infer<typeof landingContentSchema>;

/** Splits a text block into paragraphs on blank lines. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}
