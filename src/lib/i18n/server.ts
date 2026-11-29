import "server-only";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, type Locale } from "./locale";

export async function getLocale(): Promise<Locale> {
  try { return (await cookies()).get(LOCALE_COOKIE)?.value === "en" ? "en" : "th"; } catch { return "th"; }
}
