import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLocale } from "@/lib/i18n/server";
import { toEnglish } from "@/lib/i18n/translate";
import { rewritePairs } from "./service";

/**
 * English mode: skill descriptions, level descriptors and sub-skill names whose
 * Thai was reworded keep the English of their old wording (same meaning), so
 * the page translator still finds them. Thai mode: nothing.
 */
export const rewritePairsForLocale = cache(async (): Promise<Record<string, string>> => {
  if ((await getLocale()) !== "en") return {};
  try {
    return await rewritePairs(createAdminClient(), toEnglish);
  } catch {
    return {};
  }
});
