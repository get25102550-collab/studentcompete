import type { Metadata } from "next";
import { Check, ExternalLink, Route } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { pathTipsSchema } from "@/lib/ai/schemas";
import { aiConfigured } from "@/lib/ai/gemini";
import { levelName } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { Badge, Card, Ico, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState, ProgressBar } from "@/components/ui/feedback";
import { ConfirmSubmit } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { AiButton } from "@/components/ai/ai-button";
import { AiBadge } from "@/components/ai/ai-notice";
import { archivePath, generatePathTips, toggleStep } from "./actions";
import { THAI_STYLE_SINCE } from "@/lib/ai/thai-style";

export const metadata: Metadata = { title: "เส้นทางการเรียนรู้" };
const KIND = { learn: "เรียนรู้", practice: "ฝึกปฏิบัติ", evidence: "เก็บหลักฐาน", reassess: "ประเมินซ้ำ" } as const;

export default async function LearningPathPage({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const sp = await searchParams;
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const { byId } = await getCatalog();
  const { data: paths } = await supabase.from("learning_paths")
    .select("id,skill_id,from_level,target_level,created_at,archived_at,learning_path_steps(id,title,detail,step_kind,sort,completed_at,resource_id,learning_resources(url))")
    .eq("user_id", user.id).order("created_at", { ascending: false });
  const active = (paths ?? []).filter((p) => !p.archived_at);
  const archived = (paths ?? []).filter((p) => p.archived_at);
  const { data: tips } = await supabase.from("ai_insights").select("subject_id,output").eq("user_id", user.id).eq("kind", "path_tips").gte("created_at", THAI_STYLE_SINCE);

  return (
    <Page>
      <PageHeader title="เส้นทางการเรียนรู้" description="หัวข้อที่ต้องศึกษาก่อน เพื่อให้พร้อมทำแบบประเมินทักษะระดับที่คุณเลือก หาแหล่งเรียนรู้ได้เองตามสะดวก ทำทีละขั้นแล้วติ๊กว่าเสร็จ" actions={<LinkButton href="/assessments" variant="outline">เลือกทักษะที่จะพัฒนา</LinkButton>} />
      {sp.created && <Alert tone="success" title="สร้างเส้นทางแล้ว">เส้นทางเดิมของทักษะเดียวกัน (ถ้ามี) ถูกเก็บไว้ในประวัติ</Alert>}
      {!active.length && <Card><EmptyState icon={Route} title="ยังไม่มีเส้นทางการเรียนรู้" description="ไปที่หน้าแบบประเมินทักษะ เลือกระดับที่อยากทำ แล้วกด “เลือกพัฒนาทักษะนี้” ระบบจะบอกว่าต้องศึกษาอะไรก่อน" primary={<LinkButton href="/assessments" size="sm">ไปที่แบบประเมินทักษะ</LinkButton>} /></Card>}
      {active.map((p) => {
        const steps = [...p.learning_path_steps].sort((a, b) => a.sort - b.sort);
        const done = steps.filter((s) => s.completed_at).length;
        const t = tips?.find((x) => x.subject_id === p.id);
        const tp = t ? pathTipsSchema.safeParse(t.output) : null;
        return (
          <Card key={p.id} title={`${byId.get(p.skill_id)?.name_th}: ${levelName(p.from_level ? (p.from_level as 1) : "none")} → ${levelName(p.target_level as 1)}`} subtitle={`สร้างเมื่อ ${thDate(p.created_at)}`}
            action={<form action={archivePath}><input type="hidden" name="path_id" value={p.id} /><ConfirmSubmit title="เก็บเส้นทางนี้เข้าประวัติ?" description="ความคืบหน้าจะยังอยู่ในประวัติ" tone="default" variant="ghost">เก็บเข้าประวัติ</ConfirmSubmit></form>}>
            <ProgressBar label="ความคืบหน้า" value={done} max={steps.length} valueText={`${done} จาก ${steps.length} ขั้น`} />
            <ol className="list-reset">
              {steps.map((s, i) => {
                const url = (s.learning_resources as unknown as { url: string } | null)?.url;
                return (
                  <li key={s.id} style={{ display: "grid", gridTemplateColumns: "40px minmax(0,1fr)", gap: 12 }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <form action={toggleStep}>
                        <input type="hidden" name="step_id" value={s.id} /><input type="hidden" name="done" value={s.completed_at ? "0" : "1"} />
                        <button type="submit" aria-label={s.completed_at ? `ยกเลิกการทำเสร็จ: ${s.title}` : `ทำเสร็จแล้ว: ${s.title}`} aria-pressed={!!s.completed_at}
                          style={{ width: 32, height: 32, borderRadius: 999, border: `1px solid ${s.completed_at ? "var(--color-primary)" : "var(--color-border-strong)"}`, background: s.completed_at ? "var(--color-primary)" : "var(--color-surface)", color: s.completed_at ? "#fff" : "var(--color-text-muted)", cursor: "pointer", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13 }}>
                          {s.completed_at ? <Ico icon={Check} size={14} /> : i + 1}
                        </button>
                      </form>
                      {i < steps.length - 1 && <span style={{ flex: 1, width: 1, minHeight: 20, background: s.completed_at ? "var(--color-primary-brand)" : "var(--color-border-strong)" }} />}
                    </div>
                    <div style={{ padding: "4px 0 20px" }} className="stack-sm">
                      <div className="row"><span style={{ fontWeight: 600, color: "var(--color-text-heading)" }}>{s.title}</span><Badge size="sm" tone={s.completed_at ? "success" : "neutral"}>{s.completed_at ? "เสร็จแล้ว" : KIND[s.step_kind as keyof typeof KIND]}</Badge></div>
                      {s.detail && <span className="sc-body-sm sc-secondary step-detail">{s.detail.split("\n").map((line, i) => <span key={i} style={{ display: "block" }}>{line}</span>)}</span>}
                      {url && <a href={url} target="_blank" rel="noopener noreferrer" className="row sc-body-sm">เปิดแหล่งเรียนรู้<Ico icon={ExternalLink} size={12} /></a>}
                      {s.step_kind === "reassess" && <LinkButton href="/assessments" size="sm" variant="outline">ไปทำแบบประเมิน</LinkButton>}
                      {s.step_kind === "learn" && !url && <LinkButton href={`/assessments/skill/${p.skill_id}`} size="sm" variant="outline">ดูเนื้อหาทักษะนี้</LinkButton>}
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="stack-sm">
              <span className="row sc-overline">เคล็ดลับ <AiBadge /></span>
              {tp?.success ? <ul style={{ margin: 0, paddingLeft: 18 }}>{tp.data.tips.map((x, i) => <li key={i} className="sc-body-sm">{x}</li>)}</ul>
                : aiConfigured() ? <AiButton action={generatePathTips.bind(null, p.id)} variant="ghost">ขอเคล็ดลับจาก AI</AiButton>
                : <span className="sc-body-sm sc-muted">AI ยังไม่ได้ตั้งค่า</span>}
            </div>
          </Card>
        );
      })}
      {archived.length > 0 && (
        <Card title="ประวัติเส้นทาง" variant="muted">
          <ul className="list-reset stack-sm">{archived.map((p) => <li key={p.id} className="sc-body-sm">{byId.get(p.skill_id)?.name_th} → ระดับ {p.target_level} · {p.learning_path_steps.filter((s) => s.completed_at).length}/{p.learning_path_steps.length} ขั้น · {thDate(p.created_at)}</li>)}</ul>
        </Card>
      )}
    </Page>
  );
}
