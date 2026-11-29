import { describe, expect, it } from "vitest";
import { applyRepeatRule, classifyUserAgent, deviceFromUserAgent, REPEAT_VISITS_PER_MINUTE } from "./bots";
import { buildAffiliateUrl, cleanParam } from "./affiliate-link";
import { firstIp, hashIp } from "./ip";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const CHROME_WIN =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

describe("classifyUserAgent", () => {
  it("lets real browsers through", () => {
    expect(classifyUserAgent(IPHONE)).toEqual({ bot: false, reason: null });
    expect(classifyUserAgent(CHROME_WIN)).toEqual({ bot: false, reason: null });
  });
  it("labels Google's ad crawler (served normally, just not counted as a visitor)", () => {
    expect(classifyUserAgent("Mozilla/5.0 (compatible; AdsBot-Google; +http://www.google.com/adsbot.html)")).toEqual({
      bot: true,
      reason: "crawler:google-ads",
    });
    expect(classifyUserAgent("AdsBot-Google-Mobile")).toMatchObject({ reason: "crawler:google-ads" });
  });
  it("labels other crawlers and automation", () => {
    expect(classifyUserAgent("Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/126.0.0.0 Safari/537.36").reason).toBe(
      "automation:headless-browser",
    );
    expect(classifyUserAgent("python-requests/2.31.0").reason).toBe("automation:http-library");
    expect(classifyUserAgent("curl/8.4.0").reason).toBe("automation:http-library");
    expect(classifyUserAgent("Mozilla/5.0 (compatible; AhrefsBot/7.0)").reason).toBe("crawler:seo-or-search");
    expect(classifyUserAgent("facebookexternalhit/1.1").reason).toBe("crawler:meta");
  });
  it("treats a missing or tiny user agent as a robot", () => {
    expect(classifyUserAgent(null).reason).toBe("no-user-agent");
    expect(classifyUserAgent("").reason).toBe("no-user-agent");
    expect(classifyUserAgent("Mozilla/5.0").reason).toBe("short-user-agent");
  });
});

describe("applyRepeatRule", () => {
  const human = { bot: false, reason: null };
  it("flags bursts from one network", () => {
    expect(applyRepeatRule(human, REPEAT_VISITS_PER_MINUTE - 1)).toEqual(human);
    expect(applyRepeatRule(human, REPEAT_VISITS_PER_MINUTE)).toEqual({ bot: true, reason: "repeat-visits" });
  });
  it("keeps an existing label", () => {
    const b = { bot: true, reason: "crawler:bing" };
    expect(applyRepeatRule(b, 100)).toBe(b);
  });
});

describe("deviceFromUserAgent", () => {
  it("separates phone, tablet and computer", () => {
    expect(deviceFromUserAgent(IPHONE)).toBe("mobile");
    expect(deviceFromUserAgent(CHROME_WIN)).toBe("desktop");
    expect(deviceFromUserAgent("Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15")).toBe("tablet");
    expect(deviceFromUserAgent("Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/126 Safari/537.36")).toBe(
      "tablet",
    );
    expect(deviceFromUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36")).toBe(
      "mobile",
    );
    expect(deviceFromUserAgent(null)).toBe("unknown");
  });
});

describe("buildAffiliateUrl", () => {
  it("adds the click id as a unique parameter and keeps the existing query", () => {
    const u = new URL(
      buildAffiliateUrl("https://hop.clickbank.net/?affiliate=abundcon26&vendor=somevendor", { clickId: "a1b2c3d4e5f6" }),
    );
    expect(u.searchParams.get("affiliate")).toBe("abundcon26");
    expect(u.searchParams.get("vendor")).toBe("somevendor");
    expect(u.searchParams.get("unique_aff_sub1")).toBe("a1b2c3d4e5f6");
    expect(u.searchParams.get("traffic_source")).toBe("google");
    expect(u.searchParams.get("traffic_type")).toBe("search");
    expect(u.searchParams.has("tid")).toBe(false);
  });
  it("overrides parameters a stored link already had, so attribution cannot be spoofed by the template", () => {
    const u = new URL(buildAffiliateUrl("https://x.hop.clickbank.net/?unique_aff_sub1=old", { clickId: "new1" }));
    expect(u.searchParams.getAll("unique_aff_sub1")).toEqual(["new1"]);
  });
  it("rejects unsafe links", () => {
    expect(() => buildAffiliateUrl("http://x.test/", { clickId: "a" })).toThrow(/https/);
    expect(() => buildAffiliateUrl("javascript:alert(1)", { clickId: "a" })).toThrow();
    expect(() => buildAffiliateUrl("https://user:pw@x.test/", { clickId: "a" })).toThrow(/credentials/);
    expect(() => buildAffiliateUrl("not a url", { clickId: "a" })).toThrow();
  });
  it("sanitizes values", () => {
    expect(cleanParam("a b&c=d/../é")).toBe("abcd..");
    const u = new URL(buildAffiliateUrl("https://x.test/", { clickId: "id", campaign: "my camp&x=1" }));
    expect(u.searchParams.get("campaign")).toBe("mycampx1");
  });
});

describe("ip hashing", () => {
  it("is stable, keyed and never the raw address", () => {
    const a = hashIp("203.0.113.9", "secret1");
    expect(a).toBe(hashIp("203.0.113.9", "secret1"));
    expect(a).not.toBe(hashIp("203.0.113.9", "secret2"));
    expect(a).not.toContain("203");
    expect(a).toHaveLength(32);
    expect(hashIp(null, "s")).toBeNull();
  });
  it("reads the first forwarded address", () => {
    expect(firstIp("203.0.113.9, 10.0.0.1")).toBe("203.0.113.9");
    expect(firstIp("")).toBeNull();
    expect(firstIp(null)).toBeNull();
  });
});
