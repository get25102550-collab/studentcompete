import { NextResponse } from "next/server";
import { browseInstitutions, isListedInstitution, provinces, searchInstitutions, type Institution } from "@/lib/catalog/institutions";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Institution names for the school/university picker.
 * ?q= searches; ?province= lists schools in a province; ?provinces=1 lists provinces.
 * Signed-in users also see names other students added that are not in the list,
 * so a school added once can be picked by everyone after.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("provinces")) {
    return NextResponse.json({ provinces: provinces() }, { headers: { "Cache-Control": "public, max-age=86400" } });
  }
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const l = url.searchParams.get("level");
  const level = l === "high_school" || l === "university" ? l : null;
  const province = url.searchParams.get("province")?.slice(0, 60) || null;

  if (!q) return NextResponse.json({ items: browseInstitutions(level, province) }, { headers: { "Cache-Control": "public, max-age=86400" } });

  const items: Institution[] = searchInstitutions(q, level, 30);
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user && q.length >= 2) {
      const safe = q.replace(/[%_,()]/g, "");
      const { data } = await createAdminClient().from("profiles").select("institution").ilike("institution", `%${safe}%`).limit(60);
      const seen = new Set(items.map((i) => i.name));
      for (const r of data ?? []) {
        const name = r.institution?.trim();
        if (!name || seen.has(name) || isListedInstitution(name)) continue;
        seen.add(name);
        items.push({ name, detail: "เพิ่มโดยนักเรียน", kind: "added" });
        if (items.length >= 40) break;
      }
    }
  } catch { /* the built-in list is enough */ }
  return NextResponse.json({ items }, { headers: { "Cache-Control": "private, max-age=300" } });
}
