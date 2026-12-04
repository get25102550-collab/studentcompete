import type { ReactNode } from "react";
import { CalendarClock, CalendarDays, ExternalLink, GraduationCap, Info, MapPin, Search, SearchX, Users, Wallet } from "@/components/ui/icons";
import { campStatus, describeCamp, type CampRow } from "@/lib/data/camps";
import type { CompetitionStatus } from "@/lib/domain/matching";
import { CAMP_CATEGORIES } from "@/lib/options";
import { thDate } from "@/lib/format";
import { Card, Ico, LinkButton, StatusBadge } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { CompetitionCard, PosterPlaceholder } from "@/components/ui/skill";
import { Grid, PageHeader, TwoCol } from "@/components/ui/page";
import { PosterZoom } from "@/components/competitions/competition-gallery";
import { OriginalLanguageNote } from "@/components/i18n/original-language-note";

export type CampSP = { q?: string; category?: string; status?: string; level?: string };

/** Filters a fetched list the same way the competitions list does. */
export function filterCamps(rows: CampRow[], sp: CampSP, myLevel?: "high_school" | "university" | null) {
  let items = rows.map((c) => ({ c, status: campStatus(c) }));
  if (sp.status) items = items.filter((x) => x.status === (sp.status as CompetitionStatus));
  else items = items.filter((x) => x.status !== "closed");
  const level = sp.level === "mine" ? myLevel : sp.level;
  if (level === "high_school" || level === "university") items = items.filter((x) => x.c.eligibility_levels.includes(level));
  return items;
}

/** Search box, filter chips and the card grid. `base` is /camps (signed in) or /explore/camps (public). */
export function CampList({ base, sp, items, levelChips, cardActions }: {
  base: string; sp: CampSP; items: { c: CampRow; status: CompetitionStatus }[];
  levelChips: { value: string; label: string }[]; cardActions?: (c: CampRow) => ReactNode;
}) {
  const q = (sp.q ?? "").trim().slice(0, 100);
  const chip = (key: keyof CampSP, value: string | undefined, label: string) => {
    const params = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    const on = (sp[key] ?? undefined) === value;
    if (value) params.set(key, value); else params.delete(key);
    return <a key={label} href={`${base}?${params}`} className="sc-chip" aria-current={on ? "true" : undefined} style={{ textDecoration: "none" }}>{label}</a>;
  };
  const cats = [...CAMP_CATEGORIES, ...(sp.category && !CAMP_CATEGORIES.includes(sp.category) ? [sp.category] : [])];
  return (
    <>
      <form className="row" role="search" action={base} style={{ gap: 8 }}>
        <div className="sc-control" style={{ flex: "1 1 280px" }}>
          <Ico icon={Search} size={16} />
          <input name="q" defaultValue={q} placeholder="ชื่อค่าย ผู้จัด หัวข้อ หรือจังหวัด" aria-label="คำค้นหา" maxLength={100} />
        </div>
        {sp.category && <input type="hidden" name="category" value={sp.category} />}
        <button type="submit" className="sc-btn sc-btn--secondary">ค้นหา</button>
      </form>
      <div className="stack-sm">
        <div className="row" aria-label="หมวด">{chip("category", undefined, "ทุกหมวด")}{cats.map((c) => chip("category", c, c))}</div>
        <div className="row" aria-label="สถานะ">{chip("status", undefined, "ยังเปิดรับ")}{chip("status", "closing-soon", "ใกล้ปิดรับ")}{chip("status", "closed", "ปิดรับแล้ว")}
          {levelChips.map((l) => chip("level", l.value, l.label))}</div>
      </div>
      <p className="sc-body-sm sc-muted" style={{ margin: 0 }} aria-live="polite">พบ {items.length} รายการ</p>
      {items.length ? (
        <Grid min={280}>
          {items.map(({ c, status }) => {
            const d = describeCamp(c);
            return <CompetitionCard key={c.id} href={`${base}/${c.id}`} title={c.title} organizer={c.organizer} category={c.category} status={status} deadline={d.deadline}
              dates={d.dates} fee={d.fee} eligibility={d.eligibility} location={d.location} poster={c.poster_url} actions={cardActions?.(c)} />;
          })}
        </Grid>
      ) : (
        <Card><EmptyState icon={SearchX} title="ไม่พบค่ายที่ตรงกับเงื่อนไข" description="ลองลบตัวกรองหรือเปลี่ยนคำค้นหา" primary={<LinkButton href={base} variant="outline" size="sm">ล้างตัวกรอง</LinkButton>} /></Card>
      )}
    </>
  );
}

/** Header, details card and poster for one camp. `side` and `extra` add the signed-in or visitor parts. */
export function CampDetail({ c, back, actions, extra }: { c: CampRow; back: string; actions?: ReactNode; extra?: ReactNode }) {
  const d = describeCamp(c);
  return (
    <>
      <PageHeader eyebrow={`ค่ายวิชาการ · ${c.category}`} title={c.title} description={c.organizer}
        meta={<div className="row" style={{ marginTop: 4 }}><StatusBadge status={campStatus(c)} /></div>}
        actions={<><LinkButton href={back} variant="ghost">กลับไปที่รายการ</LinkButton>{actions}<LinkButton href={c.official_url} external iconRight={ExternalLink}>สมัครที่เว็บไซต์ทางการ</LinkButton></>} />
      <TwoCol side={320}>
        <div className="stack" style={{ gap: 24, minWidth: 0 }}>
          <Card title="รายละเอียด">
            {c.description ? <><p lang="th" data-no-translate style={{ margin: 0, whiteSpace: "pre-line" }}>{c.description}</p><OriginalLanguageNote /></> : <p className="sc-muted" style={{ margin: 0 }}>ผู้จัดไม่ได้ให้รายละเอียดเพิ่มเติม</p>}
            <div className="sc-meta" style={{ flexDirection: "column", gap: 8 }}>
              {d.deadline && <span><Ico icon={CalendarClock} size={14} />ปิดรับสมัคร {d.deadline}</span>}
              {d.dates && <span><Ico icon={CalendarDays} size={14} />{d.dates}</span>}
              <span><Ico icon={MapPin} size={14} />{d.location}</span>
              {d.fee && <span><Ico icon={Wallet} size={14} />{d.fee}</span>}
              {d.seats && <span><Ico icon={Users} size={14} />{d.seats}</span>}
              <span><Ico icon={GraduationCap} size={14} />{d.eligibility}{c.min_year || c.max_year ? ` · ชั้นปี ${c.min_year ?? 1}–${c.max_year ?? "ขึ้นไป"}` : ""}</span>
            </div>
            {c.eligibility_note && <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>เงื่อนไขเพิ่มเติม: <span lang="th" data-no-translate>{c.eligibility_note}</span></p>}
            <p className="sc-body-sm sc-muted" style={{ margin: 0 }}><Ico icon={Info} size={12} /> ข้อมูลจากผู้จัด{c.source_checked_at ? ` ตรวจสอบล่าสุด ${thDate(c.source_checked_at)}` : ""} รายละเอียดอาจเปลี่ยนแปลง ตรวจสอบที่เว็บไซต์ทางการก่อนสมัคร</p>
          </Card>
          {extra}
        </div>
        <div className="stack">
          {c.poster_url ? <PosterZoom src={c.poster_url} title={c.title} /> : (
            <div style={{ position: "relative", aspectRatio: "3/4", borderRadius: 8, overflow: "hidden", border: "1px solid var(--color-border)" }}><PosterPlaceholder category={c.category} /></div>
          )}
        </div>
      </TwoCol>
    </>
  );
}
