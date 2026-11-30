import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { bankReady } from "@/lib/question-bank/db";
import { availableBlueprints } from "@/lib/question-bank/assessment-service";
import type { Skill } from "@/lib/data/skills";
import { thDate } from "@/lib/format";
import { Badge, Card } from "@/components/ui/core";
import { ActionForm, FormMessage, SubmitButton } from "@/components/ui/forms";
import { startBankAttemptAction } from "./bank-actions";

/** Bank-based assessments (standardized + adaptive practice). Hidden until the feature is installed. */
export async function BankSection({ userId, skills }: { userId: string; skills: Map<number, Skill> }) {
  if (!(await bankReady())) return null;
  const admin = createAdminClient();
  const blueprints = await availableBlueprints(admin);
  if (!blueprints.length) return null;
  const { data: attempts } = await admin.from("bank_attempts").select("id,blueprint_id,mode,status,score_pct,passed,started_at").eq("user_id", userId).order("started_at", { ascending: false }).limit(30);
  const bySkill = new Map<number, typeof blueprints>();
  for (const b of blueprints) bySkill.set(b.skill_id, [...(bySkill.get(b.skill_id) ?? []), b]);
  return (
    <section className="stack" data-reveal>
      <h2 className="sc-h3">แบบประเมินตามระดับ <span className="sc-body-sm sc-muted" style={{ fontWeight: 400 }}>ข้อสอบจากคลังที่ผ่านการตรวจแล้ว</span></h2>
      <p className="sc-body-sm sc-muted" style={{ margin: 0 }}><strong>แบบมาตรฐาน</strong> ใช้ยืนยันระดับทักษะ ทุกคนได้โครงสร้างข้อสอบเดียวกัน · <strong>ฝึกทำ</strong> ปรับความยากตามคำตอบ เห็นเฉลยทันที แต่ไม่เปลี่ยนระดับทักษะ</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))", gap: 16 }}>
        {[...bySkill].map(([skillId, list]) => (
          <Card key={skillId} title={skills.get(skillId)?.name_th ?? "ทักษะ"}>
            <div className="stack-sm">
              {list.map((b) => {
                const mine = (attempts ?? []).filter((x) => x.blueprint_id === b.id);
                const open = mine.find((x) => x.status === "in_progress");
                const last = mine.find((x) => x.status === "completed");
                return (
                  <div key={b.id} className="stack-sm" style={{ gap: 4 }}>
                    <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
                      <span className="row sc-body-sm" style={{ gap: 6 }}>
                        <Badge size="sm" tone={b.mode === "standardized" ? "navy" : "info"}>{b.mode === "standardized" ? "มาตรฐาน" : "ฝึก"}</Badge>
                        ระดับ {b.proficiency_level} · {b.total_questions} ข้อ{b.time_limit_minutes ? ` · ${b.time_limit_minutes} นาที` : ""}
                      </span>
                      {open ? <Link className="sc-btn sc-btn--primary sc-btn--sm" href={`/assessments/bank/${open.id}`}>ทำต่อ</Link> : (
                        <ActionForm action={startBankAttemptAction} refreshOnSuccess={false}>
                          <input type="hidden" name="blueprint_id" value={b.id} />
                          <SubmitButton size="sm" variant={last ? "outline" : "primary"} pendingText="กำลังเตรียม">{last ? "ทำอีกครั้ง" : "เริ่ม"}</SubmitButton>
                          <FormMessage />
                        </ActionForm>
                      )}
                    </div>
                    {last && <Link href={`/assessments/bank/${last.id}`} className="sc-body-sm sc-muted">ครั้งล่าสุด {thDate(last.started_at)}: {last.score_pct}%{b.mode === "standardized" ? (last.passed ? " ผ่าน" : " ยังไม่ผ่าน") : " (คะแนนฝึก)"}</Link>}
                  </div>
                );
              })}
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
