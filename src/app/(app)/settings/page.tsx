import type { Metadata } from "next";
import { z } from "zod";
import { headers } from "next/headers";
import { Badge, Card, PageHeader } from "@/components/ui/primitives";
import { ClickBankCard } from "@/components/settings/ClickBankCard";
import { GoogleAdsCard } from "@/components/settings/GoogleAdsCard";
import { LimitsForm, WorkspaceForm, type LimitsValues } from "@/components/settings/Forms";
import { requireContext, roleAtLeast } from "@/server/context";
import { getLatestFx } from "@/server/dashboard";

export const metadata: Metadata = { title: "Settings" };

const num = z.coerce.number();
const limitsSchema = z.object({
  daily_budget_usd: num,
  monthly_budget_usd: num,
  max_cpc_usd: num,
  max_cpa_usd: num,
  min_margin_usd: num,
  max_spend_per_product_usd: num,
  max_spend_per_campaign_usd: num,
  no_conversion_spend_alert_usd: num,
  auto_optimization_enabled: z.boolean(),
  auto_pause_enabled: z.boolean(),
  updated_at: z.string(),
});

const PLATFORM_LABEL: Record<string, string> = {
  clickbank: "ClickBank",
  digistore24: "Digistore24",
  smartadv: "SmartAdv",
  manual: "Manual",
};
const PLATFORM_PHASE: Record<string, string> = {
  clickbank: "Phase 2",
  digistore24: "Phase 3",
  smartadv: "After documentation is validated",
};

export default async function SettingsPage() {
  const ctx = await requireContext();
  const canEdit = roleAtLeast(ctx.role, "admin");

  const [limitsRes, connRes, fx, secretsRes] = await Promise.all([
    ctx.supabase
      .from("financial_limits")
      .select(
        "daily_budget_usd, monthly_budget_usd, max_cpc_usd, max_cpa_usd, min_margin_usd, max_spend_per_product_usd, max_spend_per_campaign_usd, no_conversion_spend_alert_usd, auto_optimization_enabled, auto_pause_enabled, updated_at",
      )
      .eq("workspace_id", ctx.workspace.id)
      .single(),
    ctx.supabase
      .from("platform_connections")
      .select("platform, status, last_sync_at, last_error, webhook_token, account_nickname, account_label, verified_at, last_event_at")
      .eq("workspace_id", ctx.workspace.id)
      .order("platform"),
    getLatestFx(ctx),
    ctx.supabase.rpc("integration_secret_status", { p_workspace: ctx.workspace.id }),
  ]);
  if (limitsRes.error) throw new Error(`Failed to load limits: ${limitsRes.error.message}`);
  if (connRes.error) throw new Error(`Failed to load connections: ${connRes.error.message}`);
  const limits = limitsSchema.parse(limitsRes.data);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const secrets = (secretsRes.data ?? []) as { platform: string; name: string; hint: string }[];
  const hint = (name: string) => secrets.find((x) => x.platform === "clickbank" && x.name === name)?.hint ?? null;
  const cb = (connRes.data ?? []).find((c) => c.platform === "clickbank");
  const ga = (connRes.data ?? []).find((c) => c.platform === "google_ads");
  const gaEmail = secrets.find((x) => x.platform === "google_ads" && x.name === "google_service_account")?.hint ?? null;
  const { updated_at, ...values } = limits;

  return (
    <>
      <PageHeader title="Settings" subtitle="Workspace, financial guardrails and integrations" />
      <div className="space-y-4">
        <Card title="Workspace">
          <WorkspaceForm name={ctx.workspace.name} displayCurrency={ctx.workspace.displayCurrency} canEdit={canEdit} />
        </Card>

        <Card
          title="Financial limits & protection"
          subtitle={`0 means "not set". Last updated ${new Date(updated_at).toISOString().slice(0, 16).replace("T", " ")} UTC. Every change is audited.`}
        >
          <LimitsForm values={values as LimitsValues} canEdit={canEdit} />
        </Card>

        {cb && (
          <Card title="ClickBank" subtitle="Sales, refunds and chargebacks flow in automatically. Secrets are stored server-side only.">
            <ClickBankCard
              canEdit={canEdit}
              webhookUrl={`${origin}/api/webhooks/clickbank/${cb.webhook_token}`}
              status={String(cb.status)}
              nickname={cb.account_nickname}
              verifiedAt={cb.verified_at}
              lastEventAt={cb.last_event_at}
              lastError={cb.last_error}
              insHint={hint("ins_secret_key")}
              apiHint={hint("api_key")}
            />
          </Card>
        )}

        {ga && (
          <Card title="Google Ads" subtitle="Lets the system read results and, once you approve, manage campaigns. The key is stored server-side only.">
            <GoogleAdsCard
              canEdit={canEdit}
              status={String(ga.status)}
              managerId={ga.account_label}
              serviceAccountEmail={gaEmail}
              verifiedAt={ga.verified_at}
              lastError={ga.last_error}
            />
          </Card>
        )}

        <Card title="Other platforms" subtitle="Credentials are stored server-side only, never in the browser.">
          <ul className="divide-y divide-line">
            {(connRes.data ?? []).filter((c) => c.platform !== "clickbank" && c.platform !== "google_ads").map((c) => (
              <li key={c.platform} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-ink">{PLATFORM_LABEL[c.platform] ?? c.platform}</p>
                  <p className="text-xs text-muted">{PLATFORM_PHASE[c.platform] ?? ""}</p>
                </div>
                <Badge tone={c.status === "connected" ? "good" : c.status === "error" ? "critical" : "neutral"}>
                  {String(c.status).replace("_", " ")}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Exchange rate (USD → BRL)">
          {fx ? (
            <p className="text-sm text-ink-2">
              1 USD = <span className="font-medium text-ink">{fx.rate.toFixed(4)} BRL</span> · {fx.source} · {fx.rateDate}
            </p>
          ) : (
            <p className="text-sm text-muted">
              No rate stored yet. The daily FX job fills this automatically once deployed (see docs/SETUP.md).
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
