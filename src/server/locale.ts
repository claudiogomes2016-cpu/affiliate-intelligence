import "server-only";
import { cookies } from "next/headers";
import { parseLocale, type Locale } from "@/lib/i18n/messages";

/** Interface language of the current request (cookie, Portuguese by default). */
export async function getLocale(): Promise<Locale> {
  return parseLocale((await cookies()).get("locale")?.value);
}
