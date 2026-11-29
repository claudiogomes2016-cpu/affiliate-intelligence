"use server";

import { revalidatePath } from "next/cache";
import { requireContext, roleAtLeast } from "@/server/context";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { safeErrorMessage } from "@/lib/safe-error";
import { fetchAccessToken, GoogleAdsConfigError, parseServiceAccount } from "@/integrations/google-ads/service-account";
import {
  DEFAULT_API_VERSION,
  digitsOnly,
  formatCustomerId,
  GoogleAdsError,
  isCustomerId,
  listAccessibleCustomers,
  listClientAccounts,
  type ClientAccount,
} from "@/integrations/google-ads/client";
import { syncWorkspace } from "@/server/google-ads-sync";
import type { FormState } from "./auth";

export interface AdsState extends FormState {
  accounts?: ClientAccount[];
}

class NotAdminError extends Error {}

async function requireAdmin() {
  const ctx = await requireContext();
  if (!roleAtLeast(ctx.role, "admin")) throw new NotAdminError("Only workspace admins can manage integrations.");
  return ctx;
}

function failure(e: unknown, context: string): AdsState {
  if (e instanceof NotAdminError || e instanceof GoogleAdsConfigError || e instanceof GoogleAdsError) return { error: e.message };
  return { error: safeErrorMessage(e, context) };
}

const version = () => process.env.GOOGLE_ADS_API_VERSION?.trim() || DEFAULT_API_VERSION;

/** Signs in with the stored key and reads the accounts under the manager account. */
async function checkConnection(workspaceId: string): Promise<{ accounts: ClientAccount[]; managerId: string }> {
  const db = createSupabaseAdminClient();
  const [{ data: secret }, { data: conn }] = await Promise.all([
    db.from("integration_secrets").select("value").eq("workspace_id", workspaceId).eq("platform", "google_ads").eq("name", "google_service_account").maybeSingle(),
    db.from("platform_connections").select("account_label").eq("workspace_id", workspaceId).eq("platform", "google_ads").maybeSingle(),
  ]);
  if (!secret) throw new GoogleAdsConfigError("No Google key saved yet.");
  const managerId = digitsOnly(conn?.account_label ?? "");
  if (!isCustomerId(managerId)) throw new GoogleAdsConfigError("Save the 10-digit manager account id first.");

  const sa = parseServiceAccount(secret.value);
  const accessToken = await fetchAccessToken(sa);
  const auth = { accessToken, loginCustomerId: managerId, developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim() || undefined };
  await listAccessibleCustomers(auth, version());
  const accounts = await listClientAccounts(auth, version());
  return { accounts, managerId };
}

async function recordResult(workspaceId: string, ok: boolean, error: string | null) {
  await createSupabaseAdminClient()
    .from("platform_connections")
    .update({
      status: ok ? "connected" : "error",
      last_error: error,
      last_sync_at: new Date().toISOString(),
      ...(ok ? { verified_at: new Date().toISOString() } : {}),
    })
    .eq("workspace_id", workspaceId)
    .eq("platform", "google_ads");
}

export async function saveGoogleAdsKey(_prev: AdsState, formData: FormData): Promise<AdsState> {
  try {
    const ctx = await requireAdmin();
    const managerId = digitsOnly(String(formData.get("manager_id") ?? ""));
    if (!isCustomerId(managerId)) return { error: "The manager account id must have 10 digits, like 511-308-5247." };

    const keyText = String(formData.get("service_account") ?? "").trim();
    const hasNewKey = keyText.length > 0;
    if (hasNewKey) {
      parseServiceAccount(keyText);
      const { error } = await ctx.supabase.rpc("set_integration_secret", {
        p_workspace: ctx.workspace.id,
        p_platform: "google_ads",
        p_name: "google_service_account",
        p_value: keyText,
      });
      if (error) return { error: "Could not save the key. Check that you pasted the whole file." };
    }
    const { data, error } = await ctx.supabase
      .from("platform_connections")
      .update({ account_label: managerId })
      .eq("workspace_id", ctx.workspace.id)
      .eq("platform", "google_ads")
      .select("id");
    if (error || !data?.length) return { error: "Could not save the manager account id." };
    revalidatePath("/settings");

    try {
      const { accounts } = await checkConnection(ctx.workspace.id);
      await recordResult(ctx.workspace.id, true, null);
      revalidatePath("/settings");
      return { accounts, message: `Saved and connected. ${accounts.length} account(s) under ${formatCustomerId(managerId)}.` };
    } catch (e) {
      const text = failure(e, "google-ads.save").error ?? "Unknown error";
      await recordResult(ctx.workspace.id, false, text);
      revalidatePath("/settings");
      return { message: `Saved, but the connection test did not pass yet: ${text}` };
    }
  } catch (e) {
    return failure(e, "google-ads.save");
  }
}

export async function testGoogleAdsConnection(): Promise<AdsState> {
  try {
    const ctx = await requireAdmin();
    try {
      const { accounts, managerId } = await checkConnection(ctx.workspace.id);
      await recordResult(ctx.workspace.id, true, null);
      revalidatePath("/settings");
      return { accounts, message: `Connected. ${accounts.length} account(s) under ${formatCustomerId(managerId)}.` };
    } catch (e) {
      const text = failure(e, "google-ads.test").error ?? "Unknown error";
      await recordResult(ctx.workspace.id, false, text);
      revalidatePath("/settings");
      return { error: text };
    }
  } catch (e) {
    return failure(e, "google-ads.test");
  }
}

/** Reads the last 30 days of results now, instead of waiting for the daily job. */
export async function syncGoogleAdsNow(): Promise<AdsState> {
  try {
    const ctx = await requireAdmin();
    const r = await syncWorkspace(ctx.workspace.id, 30);
    revalidatePath("/settings");
    revalidatePath("/dashboard");
    if (r.error) return { error: r.error };
    const synced = r.accounts.filter((a) => a.synced).length;
    const failed = r.accounts.filter((a) => a.error && !a.error.endsWith("skipped."));
    if (failed.length > 0) {
      return { error: `${failed.length} account(s) failed: ${failed.map((a) => `${formatCustomerId(a.id)} (${a.error})`).join("; ")}` };
    }
    return {
      message:
        r.totalRows === 0
          ? `Read ${synced} account(s). No campaign results in the last 30 days yet: that is expected until the first campaign runs.`
          : `Read ${synced} account(s): ${r.totalRows} daily result row(s) saved. The dashboard is up to date.`,
    };
  } catch (e) {
    return failure(e, "google-ads.sync");
  }
}
