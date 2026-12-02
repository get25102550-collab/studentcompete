import { describeCompetition, getCompetition } from "@/lib/data/competitions";
import { competitionStatus } from "@/lib/domain/matching";
import { fetchPoster, renderShareCard } from "@/lib/og-card";

const UUID = /^[0-9a-f-]{36}$/i;

/** 1200x630 link-preview image for /explore/[id] (see src/lib/og-card.tsx). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = UUID.test(id) ? await getCompetition(id) : null;
  if (!c || !c.is_published) return Response.redirect(new URL("/og-image.jpg", _req.url), 302);
  const d = describeCompetition(c);
  const open = competitionStatus(c.deadline) !== "closed";
  const poster = await fetchPoster(c.poster_url);
  return renderShareCard({
    kicker: `การแข่งขัน · ${c.category}`,
    title: c.title,
    organizer: c.organizer,
    facts: [d.deadline ? (open ? `ปิดรับสมัคร ${d.deadline}` : `ปิดรับสมัครแล้ว (${d.deadline})`) : null, `สำหรับ${d.eligibility}`, d.format],
    poster,
  });
}
