import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/env";
import { PREF_FOR } from "@/lib/email/jobs";
import { isKind, isToken, updatePrefsByToken } from "@/lib/email/preferences";

export const dynamic = "force-dynamic";

/**
 * One-click unsubscribe (RFC 8058). Mail apps POST here when the student taps
 * "Unsubscribe" next to the sender. A plain GET (a person clicking, or a link
 * scanner) changes nothing and opens the preferences page instead.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const t = url.searchParams.get("t"), k = url.searchParams.get("k");
  if (!isToken(t) || !isKind(k)) return new Response("Bad request", { status: 400 });
  const ok = await updatePrefsByToken(t, { [PREF_FOR[k]]: false });
  return new Response(ok ? "Unsubscribed" : "Not found", { status: ok ? 200 : 404 });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const t = url.searchParams.get("t") ?? "", k = url.searchParams.get("k") ?? "";
  const dest = new URL(`${SITE_URL}/email/preferences`);
  if (isToken(t)) dest.searchParams.set("t", t);
  if (isKind(k)) dest.searchParams.set("off", k);
  return NextResponse.redirect(dest, 303);
}
