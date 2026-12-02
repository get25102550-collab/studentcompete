import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, withinLimits } from "@/lib/security/rate-limit";

/**
 * Records one visit to the public /explore pages per visitor per day, for the
 * "distinct visitors" count on /admin/usage. Signed-in users are counted by
 * user id; everyone else by a random id their browser keeps in localStorage.
 * Only a salted hash is stored: no IP, email or browser details.
 */
const BOT = /bot|crawl|spider|slurp|preview|lighthouse|headless|facebookexternalhit|embedly|monitor/i;
const VID = /^[0-9a-f-]{16,64}$/i;

export async function POST(req: Request) {
  if (BOT.test(req.headers.get("user-agent") ?? "")) return new NextResponse(null, { status: 204 });
  const body = (await req.json().catch(() => null)) as { vid?: unknown } | null;
  const vid = typeof body?.vid === "string" && VID.test(body.vid) ? body.vid.toLowerCase() : null;

  let userId: string | null = null;
  try {
    const { data } = await (await createClient()).auth.getUser();
    userId = data.user?.id ?? null;
  } catch { /* count as anonymous */ }
  if (!userId && !vid) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  if (!(await withinLimits([["track_ip", await clientIp()]]))) return new NextResponse(null, { status: 429 });

  const subject = userId ? `u:${userId}` : `a:${vid}`;
  const visitor = createHash("sha256").update(`${process.env.RATE_LIMIT_SALT ?? "sc"}:explore:${subject}`).digest("hex").slice(0, 40);
  const day = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // Bangkok date
  try {
    const { error } = await createAdminClient().from("explore_visits")
      .upsert({ day, visitor, signed_in: !!userId }, { onConflict: "day,visitor", ignoreDuplicates: true });
    if (error) console.error("[track-explore]", error.message);
  } catch { /* server key missing: skip silently */ }
  return new NextResponse(null, { status: 204 });
}
