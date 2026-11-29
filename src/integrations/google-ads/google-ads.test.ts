import { createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ADS_SCOPE, fetchAccessToken, GoogleAdsConfigError, parseServiceAccount, signJwt, TOKEN_URL } from "./service-account";
import { explainError, formatCustomerId, isCustomerId, listAccessibleCustomers, listClientAccounts } from "./client";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const keyJson = {
  type: "service_account",
  project_id: "affiliate-test",
  client_email: "robot@affiliate-test.iam.gserviceaccount.com",
  private_key: privateKey,
  token_uri: "https://evil.example/steal",
};

describe("service account key", () => {
  it("parses a real-shaped key", () => {
    expect(parseServiceAccount(JSON.stringify(keyJson)).client_email).toBe(keyJson.client_email);
  });
  it("rejects bad input without echoing it", () => {
    for (const bad of ["not json", "{}", JSON.stringify({ ...keyJson, type: "authorized_user" }), JSON.stringify({ ...keyJson, client_email: "a@gmail.com" })]) {
      try {
        parseServiceAccount(bad);
        throw new Error("should fail");
      } catch (e) {
        expect(e).toBeInstanceOf(GoogleAdsConfigError);
        expect((e as Error).message).not.toContain("BEGIN PRIVATE KEY");
      }
    }
  });
  it("signs a JWT that verifies with the public key, with the right claims", () => {
    const sa = parseServiceAccount(JSON.stringify(keyJson));
    const jwt = signJwt(sa, 1_800_000_000);
    const [h, c, s] = jwt.split(".") as [string, string, string];
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    expect(JSON.parse(Buffer.from(c, "base64url").toString())).toEqual({
      iss: keyJson.client_email, scope: ADS_SCOPE, aud: TOKEN_URL, iat: 1_800_000_000, exp: 1_800_003_600,
    });
    expect(createVerify("RSA-SHA256").update(`${h}.${c}`).verify(publicKey, Buffer.from(s, "base64url"))).toBe(true);
  });
  it("sends the signed request only to Google's fixed token endpoint", async () => {
    const calls: { url: string; body: string }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) });
      return new Response(JSON.stringify({ access_token: "tok123", expires_in: 3599 }), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await fetchAccessToken(parseServiceAccount(JSON.stringify(keyJson)), f)).toBe("tok123");
    expect(calls[0]!.url).toBe("https://oauth2.googleapis.com/token");
    expect(calls[0]!.body).toContain("grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer");
  });
  it("explains a rejected key", async () => {
    const f = (async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })) as unknown as typeof fetch;
    await expect(fetchAccessToken(parseServiceAccount(JSON.stringify(keyJson)), f)).rejects.toThrow(/rejected the key/);
  });
});

describe("Google Ads client", () => {
  const ok = (body: unknown) => {
    const calls: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;
    return { f, calls };
  };

  it("lists accessible customers and never sends a developer token unless configured", async () => {
    const { f, calls } = ok({ resourceNames: ["customers/5113085247", "customers/8944664721"] });
    expect(await listAccessibleCustomers({ accessToken: "t" }, "v26", f)).toEqual(["5113085247", "8944664721"]);
    expect(calls[0]!.url).toBe("https://googleads.googleapis.com/v26/customers:listAccessibleCustomers");
    const h = calls[0]!.init.headers as Record<string, string>;
    expect(h.Authorization).toBe("Bearer t");
    expect("developer-token" in h).toBe(false);
  });
  it("calls through the manager account with hyphen-free login-customer-id", async () => {
    const { f, calls } = ok({
      results: [{ customerClient: { id: "8944664721", descriptiveName: "Conta 1", currencyCode: "BRL", status: "ENABLED", manager: false } }],
    });
    const accounts = await listClientAccounts({ accessToken: "t", loginCustomerId: "511-308-5247" }, "v26", f);
    expect(accounts).toEqual([{ id: "8944664721", name: "Conta 1", currency: "BRL", status: "ENABLED", isManager: false }]);
    expect(calls[0]!.url).toBe("https://googleads.googleapis.com/v26/customers/5113085247/googleAds:search");
    expect((calls[0]!.init.headers as Record<string, string>)["login-customer-id"]).toBe("5113085247");
    // Regression: Google answers PAGE_SIZE_NOT_SUPPORTED when the search body carries a pageSize.
    const sent = JSON.parse(String(calls[0]!.init.body)) as Record<string, unknown>;
    expect(Object.keys(sent)).toEqual(["query"]);
    expect(sent.query).toMatch(/FROM customer_client/);
  });
  it("sends a developer token only when one is set", async () => {
    const { f, calls } = ok({ resourceNames: [] });
    await listAccessibleCustomers({ accessToken: "t", developerToken: "dev" }, "v26", f);
    expect((calls[0]!.init.headers as Record<string, string>)["developer-token"]).toBe("dev");
  });
  it("turns Google errors into actionable sentences", () => {
    const perm = explainError(403, { error: { status: "PERMISSION_DENIED", details: [{ errors: [{ errorCode: { authorizationError: "USER_PERMISSION_DENIED" } }] }] } });
    expect(perm.message).toMatch(/Admin > Access and security/);
    expect(explainError(403, { error: { message: "Google Ads API has not been used in project 123 before or it is disabled." } }).message).toMatch(/not enabled/);
    expect(explainError(403, { error: { status: "PERMISSION_DENIED" } }).message).toMatch(/Explorer/);
    expect(explainError(401, {}).message).toMatch(/sign-in/);
  });
  it("formats and validates customer ids", () => {
    expect(formatCustomerId("5113085247")).toBe("511-308-5247");
    expect(isCustomerId("511-308-5247")).toBe(true);
    expect(isCustomerId("12345")).toBe(false);
  });
});
