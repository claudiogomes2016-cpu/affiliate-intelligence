import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2, CircleDashed, PlugZap } from "lucide-react";
import { Badge, Card, PageHeader } from "@/components/ui/primitives";
import { moduleBySlug, type ModuleDef } from "@/lib/nav";
import { fill, MODULES_PT, UI, type Locale, type ModuleText } from "@/lib/i18n/messages";
import { getLocale } from "@/server/locale";

type Props = { params: Promise<{ module: string }> };

/** Text of a module in the chosen language (English is the source text in nav.ts). */
function textOf(m: ModuleDef, locale: Locale): ModuleText {
  const pt = locale === "pt-BR" ? MODULES_PT[m.slug] : undefined;
  return pt ?? { title: m.title, summary: m.summary, capabilities: m.capabilities, dependencies: m.dependencies, note: m.note };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ module }, locale] = await Promise.all([params, getLocale()]);
  const m = moduleBySlug(module);
  return { title: m && !m.live ? textOf(m, locale).title : UI[locale].notFound };
}

/** Honest placeholder for modules scheduled in later phases: no fake data. */
export default async function ModulePage({ params }: Props) {
  const [{ module }, locale] = await Promise.all([params, getLocale()]);
  const m = moduleBySlug(module);
  if (!m || m.live) notFound();
  const ui = UI[locale];
  const text = textOf(m, locale);
  const Icon = m.icon;
  return (
    <>
      <PageHeader title={text.title} subtitle={text.summary}>
        <Badge tone={m.partial ? "good" : "accent"}>{fill(m.partial ? ui.statusPartial : ui.statusPlanned, m.phase)}</Badge>
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {text.note && (
            <Card title={ui.alreadyWorks}>
              <p className="flex gap-2 text-sm text-ink-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-good" aria-hidden />
                {text.note}
              </p>
            </Card>
          )}
          <Card title={m.partial ? ui.whatPartial : ui.whatPlanned}>
            <ul className="space-y-2">
              {text.capabilities.map((c) => (
                <li key={c} className="flex gap-2 text-sm text-ink-2">
                  <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                  {c}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex items-center gap-3 rounded-lg border border-dashed border-line p-4">
              <Icon className="h-5 w-5 shrink-0 text-muted" aria-hidden />
              <p className="text-xs text-muted">{fill(m.partial ? ui.placeholderPartial : ui.placeholderPlanned, m.phase)}</p>
            </div>
          </Card>
        </div>
        <Card title={ui.depsTitle}>
          {text.dependencies.length === 0 ? (
            <p className="text-sm text-muted">{ui.none}</p>
          ) : (
            <ul className="space-y-2">
              {text.dependencies.map((d) => (
                <li key={d} className="flex gap-2 text-sm text-ink-2">
                  <PlugZap className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                  {d}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-muted">{ui.depsFoot}</p>
        </Card>
      </div>
    </>
  );
}
