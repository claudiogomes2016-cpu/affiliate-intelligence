/**
 * Minimal Google Ads REST client (read-only for now).
 * https://developers.google.com/google-ads/api/rest/overview
 *
 * Calls go through a manager account: `login-customer-id` is its 10-digit id without hyphens.
 * Google retired developer tokens on 2026-09-09 (access is now per Cloud project), so the
 * `developer-token` header is only sent if one is explicitly configured.
 */
export const DEFAULT_API_VERSION = "v26";
const HOST = "https://googleads.googleapis.com";

export interface AdsAuth {
  accessToken: string;
  /** Manager account id, digits only. */
  loginCustomerId?: string;
  developerToken?: string;
}

export class GoogleAdsError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export const digitsOnly = (id: string) => id.replace(/\D/g, "");
export const isCustomerId = (id: string) => /^\d{10}$/.test(digitsOnly(id));

export function formatCustomerId(id: string): string {
  const d = digitsOnly(id);
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : id;
}

interface GoogleErrorBody {
  error?: {
    status?: string;
    message?: string;
    details?: { errors?: { errorCode?: Record<string, string>; message?: string }[] }[];
  };
}

/** Turns Google's error payload into one actionable sentence. */
export function explainError(status: number, body: GoogleErrorBody): GoogleAdsError {
  const err = body.error ?? {};
  const first = err.details?.flatMap((d) => d.errors ?? [])[0];
  const code = first?.errorCode ? Object.values(first.errorCode)[0] ?? "UNKNOWN" : (err.status ?? String(status));
  const message = `${err.message ?? ""}`.toLowerCase();

  let text: string;
  if (message.includes("has not been used in project") || message.includes("is disabled")) {
    text = "The Google Ads API is not enabled in the Google Cloud project. Enable it and try again in a couple of minutes.";
  } else if (code === "USER_PERMISSION_DENIED") {
    text = "The service account has no access to this account. In Google Ads open Admin > Access and security > Users and add the service account e-mail.";
  } else if (code === "CUSTOMER_NOT_FOUND" || code === "NOT_ADS_USER") {
    text = "Google Ads does not recognise that manager account id for this service account. Check the 10-digit id and the access you granted.";
  } else if (String(code).includes("DEVELOPER_TOKEN")) {
    text = `Google is asking for a developer token (${code}).`;
  } else if (code === "AUTHORIZATION_ERROR" || status === 403) {
    text = "Google denied access. The Cloud project may still need production access: apply for Explorer access on the Google Ads API Overview page.";
  } else if (status === 401 || code === "UNAUTHENTICATED") {
    text = "Google did not accept the sign-in. Check that the key belongs to the right service account.";
  } else if (status === 429) {
    text = "Google is limiting requests right now. Try again shortly.";
  } else {
    text = `Google Ads responded with an error (${code}).`;
  }
  return new GoogleAdsError(text, String(code), status);
}

async function request<T>(
  auth: AdsAuth,
  version: string,
  path: string,
  init: { method: "GET" | "POST"; body?: unknown },
  fetchImpl: typeof fetch,
): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${auth.accessToken}`, "content-type": "application/json" };
  if (auth.loginCustomerId) headers["login-customer-id"] = digitsOnly(auth.loginCustomerId);
  if (auth.developerToken) headers["developer-token"] = auth.developerToken;

  let res: Response;
  try {
    res = await fetchImpl(`${HOST}/${version}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new GoogleAdsError("Could not reach Google Ads. Try again in a minute.", "NETWORK", 0);
  }
  const json = (await res.json().catch(() => ({}))) as T & GoogleErrorBody;
  if (!res.ok) throw explainError(res.status, json);
  return json;
}

/** Customer ids (digits) the signed-in service account can access directly. */
export async function listAccessibleCustomers(
  auth: AdsAuth,
  version = DEFAULT_API_VERSION,
  fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
  const body = await request<{ resourceNames?: string[] }>(auth, version, "/customers:listAccessibleCustomers", { method: "GET" }, fetchImpl);
  return (body.resourceNames ?? []).map((r) => r.replace("customers/", ""));
}

export interface ClientAccount {
  id: string;
  name: string;
  currency: string;
  status: string;
  isManager: boolean;
}

/**
 * Accounts directly under a manager account (level 1).
 * No `pageSize`: the REST search method rejects it (PAGE_SIZE_NOT_SUPPORTED); Google fixes the page size.
 */
export async function listClientAccounts(
  auth: AdsAuth & { loginCustomerId: string },
  version = DEFAULT_API_VERSION,
  fetchImpl: typeof fetch = fetch,
): Promise<ClientAccount[]> {
  const query =
    "SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code, " +
    "customer_client.status, customer_client.manager FROM customer_client WHERE customer_client.level = 1";
  const body = await request<{
    results?: { customerClient?: { id?: string; descriptiveName?: string; currencyCode?: string; status?: string; manager?: boolean } }[];
  }>(auth, version, `/customers/${digitsOnly(auth.loginCustomerId)}/googleAds:search`, { method: "POST", body: { query } }, fetchImpl);
  return (body.results ?? []).flatMap((r) => {
    const c = r.customerClient;
    return c?.id
      ? [{ id: String(c.id), name: c.descriptiveName ?? "(no name)", currency: c.currencyCode ?? "?", status: c.status ?? "?", isManager: !!c.manager }]
      : [];
  });
}

/**
 * Runs a GAQL query and follows result pages. The REST search method rejects `pageSize`,
 * so only `pageToken` is sent.
 */
export async function searchAll<T>(
  auth: AdsAuth,
  customerId: string,
  query: string,
  version = DEFAULT_API_VERSION,
  fetchImpl: typeof fetch = fetch,
): Promise<T[]> {
  const out: T[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 200; page++) {
    const body = await request<{ results?: T[]; nextPageToken?: string }>(
      auth,
      version,
      `/customers/${digitsOnly(customerId)}/googleAds:search`,
      { method: "POST", body: pageToken ? { query, pageToken } : { query } },
      fetchImpl,
    );
    out.push(...(body.results ?? []));
    if (!body.nextPageToken) return out;
    pageToken = body.nextPageToken;
  }
  throw new GoogleAdsError("Google returned too many result pages.", "TOO_MANY_PAGES", 0);
}
