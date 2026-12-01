import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ExternalLink, BookOpen } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getMyLevelMap } from "@/lib/data/skills";
import { numericLevel } from "@/lib/domain/levels";
import { Card, Ico } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Grid, Page, PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "แหล่งเรียนรู้" };
/** Hidden for now (kept for later): turn on and add { href: "/learn", label: "แหล่งเรียนรู้" } back to the menu in nav.ts. */
const LEARN_ENABLED = false;
const KIND: Record<string, string> = { course: "คอร์ส", video: "วิดีโอ", article: "บทความ", practice: "แบบฝึก", docs: "เอกสาร" };

export default async function LearnPage({ searchParams }: { searchParams: Promise<{ skill?: string }> }) {
  if (!LEARN_ENABLED) redirect("/dashboard");
  const sp = await searchParams;
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ skills, byId }, levels] = await Promise.all([getCatalog(), getMyLevelMap(user.id)]);
  let q = supabase.from("learning_resources").select("id,skill_id,title,provider,url,kind,level_from,level_to,education_level,language,is_free").order("skill_id").order("level_from");
  if (sp.skill) q = q.eq("skill_id", Number(sp.skill));
  const { data } = await q;
  const list = (data ?? []).filter((r) => !r.education_level || r.education_level === profile.education_level);
  return (
    <Page>
      <PageHeader title="แหล่งเรียนรู้" description="แหล่งเรียนรู้ฟรีที่คัดตามทักษะและระดับ ลิงก์ไปยังเว็บไซต์ผู้ให้บริการโดยตรง" />
      <Alert tone="info">แหล่งเรียนรู้ส่วนใหญ่เป็นภาษาอังกฤษ ระบบแสดงว่าเหมาะกับระดับใด และเน้นรายการที่อยู่เหนือระดับปัจจุบันของคุณ</Alert>
      <div className="row">
        <a href="/learn" className="sc-chip" aria-current={!sp.skill ? "true" : undefined} style={{ textDecoration: "none" }}>ทุกทักษะ</a>
        {skills.map((s) => <a key={s.id} href={`/learn?skill=${s.id}`} className="sc-chip" aria-current={sp.skill === String(s.id) ? "true" : undefined} style={{ textDecoration: "none" }}>{s.name_th}</a>)}
      </div>
      {list.length ? (
        <Grid min={300}>
          {list.map((r) => {
            const mine = numericLevel(levels.get(r.skill_id) ?? "none");
            const fit = r.level_to > mine && r.level_from <= mine + 1;
            return (
              <a key={r.id} href={r.url} target="_blank" rel="noopener noreferrer" className="sc-card sc-card--compact sc-card--interactive" style={{ flexDirection: "row", gap: 14, alignItems: "flex-start", textDecoration: "none", color: "inherit" }}>
                <span className="sc-stat__icon" style={{ width: 40, height: 40 }}><Ico icon={BookOpen} size={20} /></span>
                <div style={{ flex: 1, minWidth: 0 }} className="stack-sm">
                  <div><h3 className="sc-card__title" style={{ fontSize: 15, lineHeight: "22px" }}>{r.title}</h3><p className="sc-card__sub">{r.provider}</p></div>
                  <div className="sc-meta" style={{ fontSize: 12 }}>
                    <span>{KIND[r.kind]}</span><span>{byId.get(r.skill_id)?.name_th} · ระดับ {Math.max(1, r.level_from)}–{r.level_to}</span>
                    {r.is_free && <span className="sc-badge sc-badge--success sc-badge--sm">ฟรี</span>}
                    {fit && <span className="sc-badge sc-badge--info sc-badge--sm">เหมาะกับระดับคุณ</span>}
                    <span>{r.language === "th" ? "ภาษาไทย" : "English"}</span>
                  </div>
                </div>
                <Ico icon={ExternalLink} size={14} />
              </a>
            );
          })}
        </Grid>
      ) : <Card><EmptyState title="ยังไม่มีแหล่งเรียนรู้สำหรับทักษะนี้" /></Card>}
    </Page>
  );
}
