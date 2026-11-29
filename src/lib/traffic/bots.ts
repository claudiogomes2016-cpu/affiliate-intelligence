/**
 * Robot detection for visits to public pre-sell pages.
 *
 * Rules that keep the account safe:
 *  - Every visitor, human or robot, is served the SAME page. Robots are only
 *    labelled in our own data (never cloaked). Google's AdsBot must be able to
 *    read the page exactly as people do.
 *  - A label is a signal for our reports, not a block.
 */

export interface BotVerdict {
  bot: boolean;
  /** Short machine-readable reason, e.g. "crawler:adsbot". */
  reason: string | null;
}

const HUMAN: BotVerdict = { bot: false, reason: null };

const CRAWLERS: [RegExp, string][] = [
  [/AdsBot-Google|Mediapartners-Google|APIs-Google|Google-Read-Aloud|GoogleOther/i, "crawler:google-ads"],
  [/Googlebot|Google-InspectionTool|Storebot-Google/i, "crawler:googlebot"],
  [/bingbot|BingPreview|msnbot/i, "crawler:bing"],
  [/facebookexternalhit|Facebot|meta-externalagent/i, "crawler:meta"],
  [/Twitterbot|LinkedInBot|Slackbot|WhatsApp|TelegramBot|Discordbot|Pinterestbot|SkypeUriPreview/i, "crawler:social-preview"],
  [/AhrefsBot|SemrushBot|MJ12bot|DotBot|PetalBot|YandexBot|Baiduspider|DuckDuckBot|Bytespider|AspiegelBot|SeznamBot/i, "crawler:seo-or-search"],
  [/Pingdom|UptimeRobot|StatusCake|Site24x7|GTmetrix|Lighthouse|PageSpeed/i, "crawler:monitoring"],
];

const AUTOMATION: [RegExp, string][] = [
  [/HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|webdriver|Cypress/i, "automation:headless-browser"],
  [/python-requests|python-urllib|aiohttp|httpx|Go-http-client|okhttp|node-fetch|axios|undici|libwww-perl|Java\/|Apache-HttpClient|curl\/|Wget\/|Scrapy|HTTrack|PostmanRuntime/i, "automation:http-library"],
];

export function classifyUserAgent(userAgent: string | null | undefined): BotVerdict {
  const ua = (userAgent ?? "").trim();
  if (ua.length === 0) return { bot: true, reason: "no-user-agent" };
  for (const [re, reason] of CRAWLERS) if (re.test(ua)) return { bot: true, reason };
  for (const [re, reason] of AUTOMATION) if (re.test(ua)) return { bot: true, reason };
  if (ua.length < 20) return { bot: true, reason: "short-user-agent" };
  return HUMAN;
}

/** Visits from the same network within a minute above this are labelled as repeat traffic. */
export const REPEAT_VISITS_PER_MINUTE = 8;

/** Combines the user-agent verdict with how often the same network just visited. */
export function applyRepeatRule(verdict: BotVerdict, recentVisitsFromSameNetwork: number): BotVerdict {
  if (verdict.bot) return verdict;
  if (recentVisitsFromSameNetwork >= REPEAT_VISITS_PER_MINUTE) return { bot: true, reason: "repeat-visits" };
  return verdict;
}

export type DeviceKind = "mobile" | "tablet" | "desktop" | "unknown";

export function deviceFromUserAgent(userAgent: string | null | undefined): DeviceKind {
  const ua = userAgent ?? "";
  if (!ua) return "unknown";
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone|BlackBerry|Opera Mini/i.test(ua)) return "mobile";
  if (/Windows NT|Macintosh|X11|CrOS|Linux/i.test(ua)) return "desktop";
  return "unknown";
}
