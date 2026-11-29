import { createHmac } from "node:crypto";

/** First address of an X-Forwarded-For style header, or null. */
export function firstIp(forwardedFor: string | null | undefined): string | null {
  const first = (forwardedFor ?? "").split(",")[0]?.trim();
  return first ? first : null;
}

/**
 * Keyed hash of an IP address: lets us count repeat visits without storing the
 * address itself (privacy by design). The key never leaves the server.
 */
export function hashIp(ip: string | null, secret: string): string | null {
  if (!ip) return null;
  return createHmac("sha256", `ip:${secret}`).update(ip).digest("hex").slice(0, 32);
}
