"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton, inputClass } from "@/components/ui/form";
import { addRadarProduct } from "@/server/actions/radar";
import type { FormState } from "@/server/actions/auth";
import type { RadarText } from "@/lib/radar/text";

export function AddProductForm({ t }: { t: RadarText }) {
  const [state, action] = useActionState<FormState, FormData>(addRadarProduct, {});
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.fName}>
          <input name="name" required maxLength={200} className={inputClass} />
        </Field>
        <Field label={t.fPlatform}>
          <select name="platform" className={inputClass} defaultValue="clickbank">
            <option value="clickbank">ClickBank</option>
            <option value="digistore24">Digistore24</option>
            <option value="smartadv">SmartAdv</option>
            <option value="manual">{t.other}</option>
          </select>
        </Field>
        <Field label={t.fCountry} hint={t.hCountry}>
          <input name="country" defaultValue="US" maxLength={2} className={inputClass} />
        </Field>
        <Field label={t.fNiche}>
          <input name="niche" maxLength={120} className={inputClass} />
        </Field>
        <Field label={t.fCommission} hint={t.hCommission}>
          <input name="commission" inputMode="decimal" className={inputClass} />
        </Field>
        <Field label={t.fGravity} hint={t.hGravity}>
          <input name="gravity" inputMode="decimal" className={inputClass} />
        </Field>
        <Field label={t.fSearches} hint={t.hSearches}>
          <input name="searches" inputMode="numeric" className={inputClass} />
        </Field>
        <Field label={t.fCpc} hint={t.hCpc}>
          <input name="cpc" inputMode="decimal" className={inputClass} />
        </Field>
      </div>
      <Field label={t.fTrend} hint={t.hTrend}>
        <input name="trend" placeholder="20, 22, 25, 24, 30, 41, 55" className={inputClass} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton>{t.save}</SubmitButton>
    </form>
  );
}
