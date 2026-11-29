import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listCompetitions } from "@/lib/data/competitions";
import { getCatalog } from "@/lib/data/skills";
import { Card, Ico } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "ค้นหา" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  await requireOnboardedUser();
  const q = (sp.q ?? "").trim().slice(0, 100);
  const supabase = await createClient();
  const { skills } = await getCatalog();
  const safe = q.replace(/[%,()*]/g, " ").trim();
  const [comps, teams] = safe ? await Promise.all([
    listCompetitions({ q: safe }),
    supabase.from("teams").select("id,name,description").or(`name.ilike.%${safe}%,description.ilike.%${safe}%`).limit(10),
  ]) : [{ data: [] }, { data: [] }];
  const sk = safe ? skills.filter((s) => (s.name_th + s.name_en + (s.description_th ?? "")).toLowerCase().includes(safe.toLowerCase())) : [];
  const total = comps.data.length + (teams.data?.length ?? 0) + sk.length;
  return (
    <Page narrow>
      <PageHeader title="ค้นหา" />
      <form action="/search" role="search" className="row">
        <div className="sc-control" style={{ flex: 1 }}><Ico icon={Search} size={16} /><input name="q" defaultValue={q} placeholder="ค้นหาการแข่งขัน ทักษะ ทีม" aria-label="ค้นหา" maxLength={100} autoFocus /></div>
        <button className="sc-btn sc-btn--secondary" type="submit">ค้นหา</button>
      </form>
      {q && total === 0 && <Card><EmptyState title={`ไม่พบผลลัพธ์สำหรับ "${q}"`} description="ลองใช้คำที่สั้นลงหรือคำอื่น" /></Card>}
      {sk.length > 0 && <Card title="ทักษะ"><ul className="list-reset stack-sm">{sk.map((s) => <li key={s.id}><Link href={`/skills/${s.id}`}>{s.name_th}</Link> <span className="sc-body-sm sc-muted">{s.name_en}</span></li>)}</ul></Card>}
      {comps.data.length > 0 && <Card title="การแข่งขัน"><ul className="list-reset stack-sm">{comps.data.map((c) => <li key={c.id}><Link href={`/competitions/${c.id}`}>{c.title}</Link> <span className="sc-body-sm sc-muted">{c.organizer}</span></li>)}</ul></Card>}
      {!!teams.data?.length && <Card title="ทีม"><ul className="list-reset stack-sm">{teams.data.map((t) => <li key={t.id}><Link href={`/teams/${t.id}`}>{t.name}</Link></li>)}</ul></Card>}
    </Page>
  );
}
