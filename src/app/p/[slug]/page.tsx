import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { landingContentSchema, paragraphs } from "@/lib/landing/content";
import { recordVisit } from "@/server/traffic";

export const dynamic = "force-dynamic";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const rowSchema = z.object({
  id: z.string().uuid(),
  workspace_id: z.string().uuid(),
  product_id: z.string().uuid().nullable(),
  locale: z.string(),
  content: landingContentSchema,
  affiliate_disclosure: z.string(),
});

async function loadPage(slug: string) {
  if (!SLUG.test(slug)) return null;
  const { data } = await createSupabaseAdminClient()
    .from("landing_pages")
    .select("id, workspace_id, product_id, locale, content, affiliate_disclosure")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!data) return null;
  const parsed = rowSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const page = await loadPage((await params).slug);
  return {
    title: page?.content.headline ?? "Not found",
    description: page?.content.subheadline,
    robots: { index: false, follow: false },
  };
}

export default async function PreSellPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const page = await loadPage(slug);
  if (!page) notFound();

  // Every visitor gets the same page; robots are only labelled in our data.
  const clickId = await recordVisit({
    workspaceId: page.workspace_id,
    landingPageId: page.id,
    productId: page.product_id,
    headers: await headers(),
    query: await searchParams,
  });
  const cta = `/out/${slug}${clickId ? `?cid=${clickId}` : ""}`;
  const c = page.content;

  return (
    <div lang={page.locale} className="min-h-screen bg-white text-slate-900">
      <main className="mx-auto max-w-xl px-5 py-8 sm:py-12">
        <p className="mb-5 rounded-lg bg-slate-100 px-3 py-2 text-xs leading-relaxed text-slate-600">{page.affiliate_disclosure}</p>
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{c.headline}</h1>
        {c.subheadline && <p className="mt-3 text-lg leading-relaxed text-slate-600">{c.subheadline}</p>}
        <a
          href={cta}
          rel="nofollow sponsored noopener"
          className="mt-6 flex min-h-14 items-center justify-center rounded-xl bg-blue-600 px-6 text-center text-lg font-semibold text-white active:bg-blue-700"
        >
          {c.cta_label}
        </a>
        {c.sections.map((s) => (
          <section key={s.title} className="mt-10">
            <h2 className="text-xl font-semibold">{s.title}</h2>
            {paragraphs(s.body).map((p, i) => (
              <p key={i} className="mt-3 text-base leading-relaxed text-slate-700">
                {p}
              </p>
            ))}
          </section>
        ))}
        <a
          href={cta}
          rel="nofollow sponsored noopener"
          className="mt-10 flex min-h-14 items-center justify-center rounded-xl bg-blue-600 px-6 text-center text-lg font-semibold text-white active:bg-blue-700"
        >
          {c.cta_label}
        </a>
        <p className="mt-8 text-xs leading-relaxed text-slate-500">
          {c.product_name} is sold by its own publisher. This page is an independent review and does not replace professional advice.
        </p>
      </main>
    </div>
  );
}
