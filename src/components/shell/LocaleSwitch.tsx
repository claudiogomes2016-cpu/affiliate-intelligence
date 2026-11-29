"use client";

import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import type { Locale } from "@/lib/i18n/messages";

const OPTIONS: { value: Locale; label: string }[] = [
  { value: "pt-BR", label: "PT" },
  { value: "en", label: "EN" },
];

export function LocaleSwitch({ locale, label }: { locale: Locale; label: string }) {
  const router = useRouter();
  const choose = (value: Locale) => {
    if (value === locale) return;
    document.cookie = `locale=${value}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  return (
    <div role="group" aria-label={label} className="flex rounded-lg border border-line bg-surface-2 p-0.5">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => choose(o.value)}
          aria-pressed={o.value === locale}
          className={clsx(
            "h-8 rounded-md px-2.5 text-xs font-semibold",
            o.value === locale ? "bg-accent text-accent-ink" : "text-ink-2 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
