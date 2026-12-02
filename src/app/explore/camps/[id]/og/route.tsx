import { campStatus, describeCamp, getCamp } from "@/lib/data/camps";
import { fetchPoster, renderShareCard } from "@/lib/og-card";

const UUID = /^[0-9a-f-]{36}$/i;

/** 1200x630 link-preview image for /explore/camps/[id] (see src/lib/og-card.tsx). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = UUID.test(id) ? await getCamp(id) : null;
  if (!c || !c.is_published) return Response.redirect(new URL("/og-image.jpg", _req.url), 302);
  const d = describeCamp(c);
  const open = campStatus(c) !== "closed";
  const poster = await fetchPoster(c.poster_url);
  return renderShareCard({
    kicker: `ค่ายวิชาการ · ${c.category}`,
    title: c.title,
    organizer: c.organizer,
    facts: [d.deadline ? (open ? `ปิดรับสมัคร ${d.deadline}` : `ปิดรับสมัครแล้ว (${d.deadline})`) : null, d.dates, d.fee ?? `สำหรับ${d.eligibility}`],
    poster,
  });
}
