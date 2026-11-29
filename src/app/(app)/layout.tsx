import { LogOut } from "lucide-react";
import { MobileNav, Sidebar, type NavLabels } from "@/components/shell/Sidebar";
import { LocaleSwitch } from "@/components/shell/LocaleSwitch";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { Badge } from "@/components/ui/primitives";
import { MODULES } from "@/lib/nav";
import { TITLES_PT, UI } from "@/lib/i18n/messages";
import { getLocale } from "@/server/locale";
import { requireContext } from "@/server/context";
import { signOut } from "@/server/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [ctx, locale] = await Promise.all([requireContext(), getLocale()]);
  const ui = UI[locale];
  const labels: NavLabels = {
    titles: Object.fromEntries(MODULES.map((m) => [m.slug, locale === "pt-BR" ? (TITLES_PT[m.slug] ?? m.title) : m.title])),
    phaseShort: ui.phaseShort,
    mainNav: ui.mainNav,
    menu: ui.menu,
    openMenu: ui.openMenu,
    closeMenu: ui.closeMenu,
  };
  return (
    <div className="min-h-screen">
      <Sidebar labels={labels} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-page/90 px-4 backdrop-blur sm:px-6">
          <MobileNav labels={labels} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{ctx.workspace.name}</p>
            <p className="truncate text-[11px] text-muted">
              {ctx.user.email} · {ui.roles[ctx.role] ?? ctx.role}
            </p>
          </div>
          <span className="hidden sm:inline-flex">
            <Badge tone="accent">{ui.usdBase}</Badge>
          </span>
          <LocaleSwitch locale={locale} label={ui.language} />
          <ThemeToggle toLight={ui.toLight} toDark={ui.toDark} />
          <form action={signOut}>
            <button
              type="submit"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink-2 hover:text-ink"
              aria-label={ui.signOut}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
