import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Lock } from "@/components/ui/icons";
import { campStatus, describeCamp, getCamp, type CampRow } from "@/lib/data/camps";
import { PUBLIC_BASE_URL } from "@/lib/env";
import { OG_SIZE, ogVersion } from "@/lib/og-card";
import { eventFields } from "@/lib/event-offer";
import { DEFAULT_OG_IMAGE, SITE_NAME, absoluteUrl, excerpt, jsonLdHtml } from "@/lib/seo";
import { Card, LinkButton } from "@/components/ui/core";
import { Page } from "@/components/ui/page";
import { CampDetail } from "@/components/camps/camp-views";

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const c = UUID.test(id) ? await getCamp(id) : null;
  if (!c || !c.is_published) return { title: "ไม่พบค่าย", robots: { index: false, follow: true } };
  const d = describeCamp(c);
  const open = campStatus(c) !== "closed";
  const title = d.deadline && open ? `${c.title} รับสมัครถึง ${d.deadline}` : `${c.title} รายละเอียดค่าย`;
  const facts = [`${c.title} จัดโดย ${c.organizer}`, `สำหรับ${d.eligibility}`, d.dates, d.fee, d.deadline ? `ปิดรับสมัคร ${d.deadline}` : null].filter(Boolean).join(" · ");
  const description = excerpt(c.description ? `${facts} — ${c.description}` : `${facts} ดูรายละเอียดและลิงก์สมัครที่เว็บไซต์ผู้จัด`, 160);
  const url = `/explore/camps/${c.id}`;
  // Our own 1200x630 card (poster drawn in when reachable), never the organiser's poster URL directly:
  // Facebook drops previews whose image is slow, huge, hotlink-protected or of unknown size.
  const images = [{ url: `${url}/og?v=${ogVersion(c.updated_at)}`, width: OG_SIZE.width, height: OG_SIZE.height, type: "image/png", alt: c.title }];
  return {
    title, description,
    keywords: [c.title, c.organizer, c.category, "ค่ายวิชาการ", "ค่ายนักเรียน", "สมัครค่าย"],
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: SITE_NAME, locale: "th_TH", url, title, description, images },
    twitter: { card: "summary_large_image", title, description, images: images.map((i) => i.url) },
  };
}

const ATTENDANCE = {
  online: "https://schema.org/OnlineEventAttendanceMode",
  onsite: "https://schema.org/OfflineEventAttendanceMode",
  hybrid: "https://schema.org/MixedEventAttendanceMode",
} as const;

/** schema.org EducationEvent + breadcrumbs, so Google can show the camp's dates and organizer. */
function campJsonLd(c: CampRow) {
  const url = absoluteUrl(`/explore/camps/${c.id}`);
  const place = { "@type": "Place", name: c.location || c.organizer, address: { "@type": "PostalAddress", addressLocality: c.location || "ประเทศไทย", addressCountry: "TH" } };
  const virtual = { "@type": "VirtualLocation", url: c.official_url };
  const location = c.location_type === "online" ? virtual : c.location_type === "onsite" ? place : [virtual, place];
  const startDate = c.starts_on ?? c.deadline;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "หน้าแรก", item: PUBLIC_BASE_URL },
        { "@type": "ListItem", position: 2, name: "รวมค่ายวิชาการ", item: absoluteUrl("/explore/camps") },
        { "@type": "ListItem", position: 3, name: c.title, item: url },
      ],
    },
  ];
  if (startDate) {
    graph.push({
      "@type": "EducationEvent",
      name: c.title,
      description: excerpt(c.description, 500) || `${c.title} จัดโดย ${c.organizer}`,
      url, startDate,
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: ATTENDANCE[c.location_type],
      location,
      image: c.poster_url ? [c.poster_url] : [absoluteUrl(DEFAULT_OG_IMAGE.url)],
      organizer: { "@type": "Organization", name: c.organizer, url: c.official_url },
      audience: { "@type": "EducationalAudience", educationalRole: "student" },
      inLanguage: "th-TH",
      ...(c.seats ? { maximumAttendeeCapacity: c.seats } : {}),
      ...eventFields({
        startDate, organizer: c.organizer, organizerUrl: c.official_url, offerUrl: c.official_url,
        deadline: c.deadline, createdAt: c.created_at, endsOn: c.ends_on, price: c.fee,
      }),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

export default async function PublicCamp({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const c = await getCamp(id);
  if (!c || !c.is_published) notFound();
  const next = encodeURIComponent(`/camps/${c.id}`);
  return (
    <Page>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(campJsonLd(c))} />
      <CampDetail c={c} back="/explore/camps"
        extra={
          <Card title={<span className="inline-form"><Lock size={18} aria-hidden /> บันทึกค่ายนี้</span>} variant="muted">
            <p style={{ margin: 0 }}>เข้าสู่ระบบเพื่อบันทึกค่ายที่สนใจ ดูงานแข่งขันที่เหมาะกับทักษะของคุณ และสร้างพอร์ตโฟลิโอ</p>
            <div className="row">
              <LinkButton href={`/login?next=${next}`}>เข้าสู่ระบบ</LinkButton>
              <LinkButton href="/signup" variant="outline">สมัครใช้งานฟรี</LinkButton>
            </div>
          </Card>
        } />
    </Page>
  );
}
