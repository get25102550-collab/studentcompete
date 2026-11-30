import { NextResponse } from "next/server";
import { searchInstitutions } from "@/lib/catalog/institutions";

/** Institution names for the school/university picker (public list, no personal data). */
export function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").slice(0, 80);
  const l = url.searchParams.get("level");
  const level = l === "high_school" || l === "university" ? l : null;
  return NextResponse.json({ items: searchInstitutions(q, level) }, { headers: { "Cache-Control": "public, max-age=86400" } });
}
