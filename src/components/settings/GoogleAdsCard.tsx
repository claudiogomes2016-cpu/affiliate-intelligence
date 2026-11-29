"use client";

import { useActionState } from "react";
import { Badge } from "@/components/ui/primitives";
import { Field, FormMessage, SubmitButton, inputClass } from "@/components/ui/form";
import { saveGoogleAdsKey, syncGoogleAdsNow, testGoogleAdsConnection, type AdsState } from "@/server/actions/google-ads";
import { formatCustomerId } from "@/integrations/google-ads/client";

export interface GoogleAdsCardProps {
  canEdit: boolean;
  status: string;
  managerId: string | null;
  serviceAccountEmail: string | null;
  verifiedAt: string | null;
  lastError: string | null;
}

const when = (s: string | null) => (s ? new Date(s).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "never");

export function GoogleAdsCard(p: GoogleAdsCardProps) {
  const [saveState, save] = useActionState<AdsState, FormData>(saveGoogleAdsKey, {});
  const [testState, test] = useActionState<AdsState>(testGoogleAdsConnection, {});
  const [syncState, sync] = useActionState<AdsState>(syncGoogleAdsNow, {});
  const accounts = testState.accounts ?? saveState.accounts;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge tone={p.status === "connected" ? "good" : p.status === "error" ? "critical" : "neutral"}>{p.status.replace("_", " ")}</Badge>
        <span>Last successful check: {when(p.verifiedAt)}</span>
        {p.lastError && <span className="text-critical">· {p.lastError}</span>}
      </div>

      <section>
        <h3 className="text-sm font-semibold text-ink">1 · Connect with a service account</h3>
        <p className="mt-1 text-xs text-muted">
          One-time setup in Google (about 15 minutes): see <code className="rounded bg-surface-3 px-1">docs/GOOGLE_ADS_SETUP.md</code>. The key is stored
          server-side only and is never shown again.
        </p>
        <form action={save} className="mt-3 space-y-3">
          <Field label="Manager account id (MCC)" hint="10 digits, e.g. 511-308-5247">
            <input name="manager_id" defaultValue={p.managerId ? formatCustomerId(p.managerId) : ""} placeholder="511-308-5247" disabled={!p.canEdit} className={inputClass} />
          </Field>
          <Field
            label="Service account key (JSON)"
            hint={p.serviceAccountEmail ? `Saved for ${p.serviceAccountEmail}. Paste a new file only to replace it.` : "Paste the whole contents of the downloaded .json file."}
          >
            <textarea
              name="service_account"
              rows={4}
              autoComplete="off"
              spellCheck={false}
              disabled={!p.canEdit}
              placeholder='{ "type": "service_account", ... }'
              className={`${inputClass} h-auto py-2 font-mono text-xs`}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton disabled={!p.canEdit}>Save and test</SubmitButton>
          </div>
          <FormMessage state={saveState} />
        </form>
      </section>

      <section>
        <h3 className="text-sm font-semibold text-ink">2 · Check the connection</h3>
        <form action={test} className="mt-2 flex flex-wrap items-center gap-3">
          <SubmitButton variant="ghost" disabled={!p.canEdit || !p.serviceAccountEmail}>
            Test connection
          </SubmitButton>
          <FormMessage state={testState} />
        </form>
        {accounts && accounts.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-muted">
                  <th className="py-2 font-medium">Account</th>
                  <th className="py-2 font-medium">Name</th>
                  <th className="py-2 font-medium">Currency</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-ink-2">
                {accounts.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 tabular text-ink">{formatCustomerId(a.id)}</td>
                    <td className="py-2">{a.name}{a.isManager ? " (manager)" : ""}</td>
                    <td className="py-2">{a.currency}</td>
                    <td className="py-2">{a.status.toLowerCase()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {accounts && accounts.length === 0 && (
          <p className="mt-3 text-xs text-muted">Connected, but no accounts are linked under this manager account yet. Accept the link requests in each account.</p>
        )}
      </section>

      <section>
        <h3 className="text-sm font-semibold text-ink">3 · Daily results</h3>
        <p className="mt-1 text-xs text-muted">
          Every morning the system reads spend, clicks and impressions of each campaign (read-only), converts to USD with the stored rate and
          updates the dashboard. Use the button to read the last 30 days now.
        </p>
        <form action={sync} className="mt-2 flex flex-wrap items-center gap-3">
          <SubmitButton variant="ghost" disabled={!p.canEdit || !p.serviceAccountEmail}>
            Sync now
          </SubmitButton>
          <FormMessage state={syncState} />
        </form>
      </section>
    </div>
  );
}
