import { CompetitionFeesFor } from "@/components/competitions/competition-fees";
import { CompetitionTracksFor } from "@/components/competitions/competition-tracks";
import { ScheduleList } from "@/components/competitions/competition-schedule";
import { getCompetitionSchedule } from "@/lib/data/competition-schedule";
import { getCompetitionFees } from "@/lib/data/competition-fees";
import type { ScheduleItem } from "@/lib/competitions/schedule";
import type { FeeItem } from "@/lib/competitions/fees";
import { eventFields, lowestFee } from "@/lib/event-offer";
import { CompetitionLinksFor } from "@/components/competitions/competition-links";
import { getCompetitionLinks } from "@/lib/data/competition-links";
import { applyTarget } from "@/lib/competitions/extra-links";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarClock, ExternalLink, GraduationCap, Info, Lock, MapPin, Users } from "@/components/ui/icons";
import { describeCompetition, getCompetition, getCompetitionGallery, type CompetitionRow } from "@/lib/data/competitions";
import { PUBLIC_BASE_URL } from "@/lib/env";
import { OG_SIZE, ogVersion } from "@/lib/og-card";
import { DEFAULT_OG_IMAGE, SITE_NAME, absoluteUrl, excerpt, jsonLdHtml } from "@/lib/seo";
import { getCatalog } from "@/lib/data/skills";
import { getAiSuggestedSkills } from "@/lib/data/ai-competition-skills";
import { competitionStatus } from "@/lib/domain/matching";
import { LEVELS } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { Badge, Card, Ico, LinkButton, StatusBadge } from "@/components/ui/core";
import { PosterPlaceholder } from "@/components/ui/skill";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { categoryLabel } from "@/lib/options";
import { CompetitionGallery, PosterZoom } from "@/components/competitions/competition-gallery";
import { ListingDescription } from "@/components/i18n/listing-description";

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const c = UUID.test(id) ? await getCompetition(id) : null;
  if (!c || !c.is_published) return { title: "ไม่พบการแข่งขัน", robots: { index: false, follow: true } };
  const d = describeCompetition(c);
  const open = competitionStatus(c.deadline) !== "closed";
  const title = d.deadline && open ? `${c.title} รับสมัครถึง ${d.deadline}` : `${c.title} รายละเอียดการแข่งขัน`;
  const facts = [`${c.title} จัดโดย ${c.organizer}`, `สำหรับ${d.eligibility}`, d.format, d.deadline ? `ปิดรับสมัคร ${d.deadline}` : null].filter(Boolean).join(" · ");
  const description = excerpt(c.description ? `${facts} — ${c.description}` : `${facts} ดูรายละเอียด ทักษะที่ควรมี และลิงก์สมัครที่เว็บไซต์ผู้จัด`, 160);
  const url = `/explore/${c.id}`;
  // Our own 1200x630 card (poster drawn in when reachable), never the organiser's poster URL directly:
  // Facebook drops previews whose image is slow, huge, hotlink-protected or of unknown size.
  const images = [{ url: `${url}/og?v=${ogVersion(c.updated_at)}`, width: OG_SIZE.width, height: OG_SIZE.height, type: "image/png", alt: c.title }];
  return {
    title, description,
    keywords: [c.title, c.organizer, c.category, "รวมงานแข่ง", "งานแข่งขัน", "สมัครแข่งขัน"],
    alternates: { canonical: url },
    // Sample rows exist only to test the app: keep them out of search results.
    robots: c.is_sample ? { index: false, follow: true } : undefined,
    openGraph: { type: "website", siteName: SITE_NAME, locale: "th_TH", url, title, description, images },
    twitter: { card: "summary_large_image", title, description, images: images.map((i) => i.url) },
  };
}

const ATTENDANCE = {
  online: "https://schema.org/OnlineEventAttendanceMode",
  onsite: "https://schema.org/OfflineEventAttendanceMode",
  hybrid: "https://schema.org/MixedEventAttendanceMode",
} as const;

/** schema.org Event + breadcrumbs, so Google can show the competition's dates and organizer. */
function competitionJsonLd(c: CompetitionRow, gallery: string[] = [], applyUrl?: string, schedule: ScheduleItem[] = [], fees: FeeItem[] = []) {
  const url = absoluteUrl(`/explore/${c.id}`);
  // No official website (e.g. only a Google Form): point at the apply link, else this page.
  const official = c.official_url ?? applyUrl ?? url;
  const place = { "@type": "Place", name: c.location || c.organizer, address: { "@type": "PostalAddress", addressLocality: c.location || "ประเทศไทย", addressCountry: "TH" } };
  const virtual = { "@type": "VirtualLocation", url: official };
  const location = c.location_type === "online" ? virtual : c.location_type === "onsite" ? place : [virtual, place];
  const startDate = c.starts_on ?? c.deadline;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "หน้าแรก", item: PUBLIC_BASE_URL },
        { "@type": "ListItem", position: 2, name: "รวมงานแข่งขัน", item: absoluteUrl("/explore") },
        { "@type": "ListItem", position: 3, name: c.title, item: url },
      ],
    },
  ];
  // Google's Event result needs a start date; skip the Event when the organizer gave none.
  if (startDate) {
    graph.push({
      "@type": "Event",
      name: c.title,
      description: excerpt(c.description, 500) || `${c.title} จัดโดย ${c.organizer}`,
      url,
      startDate,
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: ATTENDANCE[c.location_type],
      location,
      image: c.poster_url || gallery.length ? [...(c.poster_url ? [c.poster_url] : []), ...gallery] : [absoluteUrl(DEFAULT_OG_IMAGE.url)],
      organizer: { "@type": "Organization", name: c.organizer, ...(c.official_url ? { url: c.official_url } : {}) },
      audience: { "@type": "EducationalAudience", educationalRole: "student" },
      inLanguage: "th-TH",
      ...eventFields({
        startDate, organizer: c.organizer, organizerUrl: c.official_url, offerUrl: applyUrl ?? official,
        deadline: c.deadline, createdAt: c.created_at, schedule, price: lowestFee(fees),
      }),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

export default async function PublicCompetition({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  // Visitors only see published competitions (row-level security).
  const [c, catalog, gallery] = await Promise.all([getCompetition(id), getCatalog(), getCompetitionGallery(id)]);
  if (!c || !c.is_published) notFound();
  const d = describeCompetition(c);
  const [schedule, fees, links] = await Promise.all([getCompetitionSchedule(c.id), getCompetitionFees(c.id), getCompetitionLinks(c.id)]);
  const apply = applyTarget(c.official_url, links);
  const status = competitionStatus(c.deadline);
  const reqs = (c.competition_requirements ?? []).map((r) => ({ name: catalog.byId.get(r.skill_id)?.name_th ?? "ทักษะ", level: LEVELS.find((l) => l.level === r.required_level) }));
  // No listed skills: show the AI's suggestions (analysed once per competition, then stored).
  const aiSkills = reqs.length ? [] : await getAiSuggestedSkills(c.id, { competition: {
    title: c.title, organizer: c.organizer, category: c.category, description: c.description, eligibility_levels: c.eligibility_levels ?? [],
    eligibility_note: c.eligibility_note, format: c.format, team_size_min: c.team_size_min, team_size_max: c.team_size_max,
  } });
  const next = encodeURIComponent(`/competitions/${c.id}`);

  return (
    <Page>
      {!c.is_sample && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(competitionJsonLd(c, gallery, apply?.url, schedule, fees))} />}
      <PageHeader eyebrow={categoryLabel(c.category)} title={c.title} description={c.organizer}
        meta={<div className="row" style={{ marginTop: 4 }}><StatusBadge status={status} />{c.is_sample && <span className="sc-badge sc-badge--warning">ตัวอย่างสมมติ ไม่ใช่การแข่งขันจริง</span>}</div>}
        actions={<><LinkButton href="/explore" variant="ghost">กลับไปที่รายการ</LinkButton>{apply && <LinkButton href={apply.url} external iconRight={ExternalLink}>{apply.label}</LinkButton>}</>} />
      <TwoCol side={320}>
        <div className="stack" style={{ gap: 24, minWidth: 0 }}>
          <Card title="รายละเอียด">
            <ListingDescription table="competitions" id={c.id} text={c.description} />
            <div className="sc-meta" style={{ flexDirection: "column", gap: 8 }}>
              {!schedule.length && d.deadline && <span><Ico icon={CalendarClock} size={14} />ปิดรับสมัคร {d.deadline}</span>}
              {!schedule.length && c.starts_on && <span><Ico icon={CalendarClock} size={14} />เริ่มแข่งขัน {thDate(c.starts_on)}</span>}
              <span><Ico icon={Users} size={14} />{d.format}</span>
              <span><Ico icon={MapPin} size={14} />{d.location}</span>
              <span><Ico icon={GraduationCap} size={14} />{d.eligibility}{c.min_year || c.max_year ? ` · ชั้นปี ${c.min_year ?? 1}–${c.max_year ?? "ขึ้นไป"}` : ""}</span>
            </div>
            {c.eligibility_note && <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>เงื่อนไขเพิ่มเติม: <span lang="th" data-no-translate>{c.eligibility_note}</span></p>}
            <ScheduleList items={schedule} />
            <CompetitionTracksFor competitionId={c.id} />
            <CompetitionFeesFor competitionId={c.id} />
            <CompetitionLinksFor competitionId={c.id} />
            <p className="sc-body-sm sc-muted" style={{ margin: 0 }}><Ico icon={Info} size={12} /> ข้อมูลจากผู้จัด{c.source_checked_at ? ` ตรวจสอบล่าสุด ${thDate(c.source_checked_at)}` : ""} รายละเอียดอาจเปลี่ยนแปลง ตรวจสอบที่เว็บไซต์ทางการก่อนสมัคร</p>
          </Card>

          {gallery.length > 0 && (
            <Card title="ภาพเพิ่มเติม" subtitle="ภาพบรรยากาศ รางวัล และรายละเอียดอื่นจากผู้จัด แตะที่ภาพเพื่อดูขนาดเต็ม">
              <CompetitionGallery images={gallery} title={c.title} />
            </Card>
          )}

          <Card title="ทักษะที่ควรมี">
            {reqs.length ? (
              <ul className="list-reset stack-sm">
                {reqs.map((r) => <li key={r.name} className="row" style={{ justifyContent: "space-between" }}><span>{r.name}</span>{r.level && <Badge size="sm" tone="info">{`ระดับ ${r.level.level} · ${r.level.th}`}</Badge>}</li>)}
              </ul>
            ) : aiSkills.length ? (
              <div className="estimate-box">
                <p className="sc-body-sm" style={{ margin: 0, color: "var(--color-info-text)" }}>ผู้จัดไม่ได้ระบุทักษะ รายการนี้ AI วิเคราะห์จากรายละเอียดการแข่งขัน ใช้เป็นแนวทางเตรียมตัวเท่านั้น</p>
                <ul className="list-reset stack-sm">
                  {aiSkills.map((s) => { const l = LEVELS.find((x) => x.level === s.required); return <li key={s.skillId} className="row" style={{ justifyContent: "space-between" }}><span>{s.name}</span>{l && <Badge size="sm" tone="info">{`ระดับ ${l.level} · ${l.th}`}</Badge>}</li>; })}
                </ul>
              </div>
            ) : <p className="sc-muted" style={{ margin: 0 }}>ผู้จัดไม่ได้ระบุทักษะที่ต้องการ</p>}
          </Card>

          <Card title={<span className="inline-form"><Lock size={18} aria-hidden /> ความพร้อมของคุณ</span>} variant="muted">
            <p style={{ margin: 0 }}>เข้าสู่ระบบเพื่อเทียบทักษะของคุณกับที่การแข่งขันต้องการ ตรวจสิทธิ์สมัคร บันทึกการแข่งขัน และหาเพื่อนร่วมทีม</p>
            <div className="row">
              <LinkButton href={`/login?next=${next}`}>เข้าสู่ระบบ</LinkButton>
              <LinkButton href="/signup" variant="outline">สมัครใช้งานฟรี</LinkButton>
            </div>
          </Card>
        </div>
        <div className="stack">
          {c.poster_url ? <PosterZoom src={c.poster_url} title={c.title} /> : (
            <div style={{ position: "relative", aspectRatio: "3/4", borderRadius: 8, overflow: "hidden", border: "1px solid var(--color-border)" }}><PosterPlaceholder category={c.category} /></div>
          )}
        </div>
      </TwoCol>
    </Page>
  );
}
