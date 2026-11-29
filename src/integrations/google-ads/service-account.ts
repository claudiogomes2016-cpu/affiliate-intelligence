/**
 * Service-account authentication for the Google Ads API.
 * https://developers.google.com/google-ads/api/docs/oauth/service-accounts
 *
 * The key is a JSON document from Google Cloud. We sign a short-lived JWT with its private
 * key and exchange it for an access token: no human sign-in, no refresh token to expire.
 */
import { createSign } from "node:crypto";
import { z } from "zod";

export const ADS_SCOPE = "https://www.googleapis.com/auth/adwords";
/** Fixed on purpose: a key file must never be able to redirect where we send the signed request. */
export const TOKEN_URL = "https://oauth2.googleapis.com/token";

export class GoogleAdsConfigError extends Error {}

export const serviceAccountSchema = z
  .object({
    type: z.literal("service_account"),
    project_id: z.string().min(3),
    client_email: z.string().email().endsWith(".iam.gserviceaccount.com"),
    private_key: z.string().startsWith("-----BEGIN PRIVATE KEY-----"),
  })
  .passthrough();

export type ServiceAccount = z.infer<typeof serviceAccountSchema>;

/** Parses the pasted key. Error messages never echo the content. */
export function parseServiceAccount(text: string): ServiceAccount {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new GoogleAdsConfigError("That is not valid JSON. Paste the whole contents of the downloaded key file.");
  }
  const parsed = serviceAccountSchema.safeParse(raw);
  if (!parsed.success) {
    throw new GoogleAdsConfigError(
      "That JSON is not a Google service account key (it must have type, project_id, client_email and private_key).",
    );
  }
  return parsed.data;
}

const b64url = (input: Buffer | string) => Buffer.from(input).toString("base64url");

export function signJwt(sa: ServiceAccount, nowSeconds: number): string {
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({ iss: sa.client_email, scope: ADS_SCOPE, aud: TOKEN_URL, iat: nowSeconds, exp: nowSeconds + 3600 }),
  );
  const data = `${header}.${claims}`;
  let signature: string;
  try {
    signature = createSign("RSA-SHA256").update(data).sign(sa.private_key).toString("base64url");
  } catch {
    throw new GoogleAdsConfigError("The private key in that file could not be read. Download a new key and try again.");
  }
  return `${data}.${signature}`;
}

export async function fetchAccessToken(
  sa: ServiceAccount,
  fetchImpl: typeof fetch = fetch,
  now: Date = new Date(),
): Promise<string> {
  const assertion = signJwt(sa, Math.floor(now.getTime() / 1000));
  let res: Response;
  try {
    res = await fetchImpl(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new GoogleAdsConfigError("Could not reach Google to sign in. Try again in a minute.");
  }
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!res.ok || !body.access_token) {
    throw new GoogleAdsConfigError(
      body.error === "invalid_grant"
        ? "Google rejected the key. It may have been deleted or disabled: create a new key for the service account."
        : `Google refused the sign-in (${body.error ?? res.status}).`,
    );
  }
  return body.access_token;
}
