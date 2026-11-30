import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth";
import { bankReady, getSettings, requireReviewer } from "@/lib/question-bank/db";
import { ACTION_LABELS, FLAG_LABELS, TIER_LABELS, type Flag, type RuleAction, type Tier } from "@/lib/question-bank/stats";
import type { Choice } from "@/lib/question-bank/types";
import { thDateTime } from "@/lib/format";
import { Badge, Card } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { ActionForm, Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { aiRecommendationAction, decideRecommendationAction, runCalibrationAction } from "../actions";
import { NotReady, QbTabs, QuestionPreview, StatsTable, StatusPill, pct } from "../shared";

export const metadata: Metadata = { title: "ศูนย์ปรับเทียบ" };

export default async function CalibrationPage() {
  await requireReviewer();
  const header = <PageHeader title="ปรับปรุงข้อสอบจากผลจริง" description="ระบบดูผลจากคำตอบของนักเรียนวันละครั้ง ถ้าข้อไหนดูง่ายหรือยากผิดปกติ จะเสนอวิธีแก้ให้คุณตัดสิน ไม่มีอะไรเปลี่ยนจนกว่าคุณจะอนุมัติ" />;
  if (!(await bankReady())) return <Page>{header}<NotReady /></Page>;
  const admin = createAdminClient();
  const settings = await getSettings(admin);
  const fullAdmin = await isAdmin();
  const [{ data: runs }, { data: recs }] = await Promise.all([
    admin.from("calibration_runs").select("*").order("started_at", { ascending: false }).limit(5),
    admin.from("calibration_recommendations").select("*").order("created_at", { ascending: false }).limit(60),
  ]);
  const lastDone = (runs ?? []).find((r) => r.status === "completed");
  const { data: stats } = lastDone ? await admin.from("question_performance_statistics").select("*").eq("run_id", lastDone.id).order("valid_responses", { ascending: false }) : { data: [] };
  const eligible = (stats ?? []).filter((s) => s.sample_tier === "candidate" || s.sample_tier === "reliable");
  const preliminary = (stats ?? []).filter((s) => s.sample_tier === "preliminary");
  const open = (recs ?? []).filter((r) => r.status === "open");
  const decided = (recs ?? []).filter((r) => r.status !== "open").slice(0, 15);
  const aiDone = new Set((recs ?? []).filter((r) => r.origin === "ai").map((r) => r.stats_id));

  const versionIds = [...new Set([...eligible.map((s) => s.question_version_id), ...preliminary.map((s) => s.question_version_id), ...open.flatMap((r) => [r.question_version_id, r.proposed_version_id].filter(Boolean) as string[])])];
  const versions = [];
  for (let i = 0; i < versionIds.length; i += 100) {
    const { data } = await admin.from("question_versions").select("id,question_id,version,prompt,code,choices,correct_choice,explanation,difficulty,status").in("id", versionIds.slice(i, i + 100));
    versions.push(...(data ?? []));
  }
  const vById = new Map(versions.map((v) => [v.id, v]));
  const statsById = new Map((stats ?? []).map((s) => [s.id, s]));

  return (
    <Page>
      {header}
      <QbTabs active="calibration" />
      <Card padding="compact">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="sc-body-sm sc-muted">{lastDone ? `วิเคราะห์ล่าสุด ${thDateTime(lastDone.finished_at ?? lastDone.started_at)}` : "ยังไม่เคยวิเคราะห์"}</span>
          <ActionForm action={runCalibrationAction} className="row">
            <SubmitButton size="sm" variant="outline" pendingText="กำลังวิเคราะห์">วิเคราะห์ตอนนี้</SubmitButton>
            <FormMessage />
          </ActionForm>
        </div>
        <details>
          <summary className="sc-body-sm">ระบบตัดสินว่าข้อมูลพอได้อย่างไร</summary>
          <p className="sc-body-sm sc-muted" style={{ margin: "8px 0 0" }}>{`นับนักเรียนต่างคนที่เห็นข้อนั้นเป็นครั้งแรก: ต่ำกว่า ${settings.preliminary_from} คน = ข้อมูลไม่พอ, ${settings.preliminary_from}-${settings.candidate_from - 1} = เบื้องต้น, ${settings.candidate_from}-${settings.reliable_from - 1} = พร้อมพิจารณาปรับเทียบ, ${settings.reliable_from}+ = เชื่อถือได้มากขึ้น`} เกณฑ์เหล่านี้เป็นค่าตั้งต้นเพื่อการทำงาน ไม่ใช่หลักฐานความเที่ยงตรงทางสถิติ ปรับได้ในแท็บตั้งค่าขอบเขต</p>
          {!!runs?.length && (
            <div className="stack-sm" style={{ marginTop: 8 }}>
              {runs.map((r) => {
                const s = r.summary as { items?: number; responses?: number; new_recommendations?: number } | null;
                return <span key={r.id} className="sc-body-sm sc-muted">{thDateTime(r.started_at)} · {r.trigger === "scheduled" ? "อัตโนมัติ" : "สั่งเอง"} · {r.status === "completed" ? `${s?.items ?? 0} ข้อ, ${s?.responses ?? 0} คำตอบ, ข้อเสนอใหม่ ${s?.new_recommendations ?? 0}` : r.status === "failed" ? `ล้มเหลว: ${r.error}` : "กำลังทำงาน"}</span>;
              })}
            </div>
          )}
        </details>
      </Card>

      <section className="stack">
        <h2 className="sc-h3">ข้อเสนอที่รอคุณตัดสิน ({open.length})</h2>
        {!open.length ? <EmptyState title="ยังไม่มีข้อเสนอ" description="ข้อเสนอจะเกิดเมื่อข้อสอบมีข้อมูลถึงเกณฑ์และพบสัญญาณที่ควรตรวจ หรือเมื่อคุณขอให้ AI วิเคราะห์" /> : open.map((r) => {
          const v = vById.get(r.question_version_id);
          const p = r.proposed_version_id ? vById.get(r.proposed_version_id) : null;
          const s = r.stats_id ? statsById.get(r.stats_id) : null;
          const ev = r.evidence as { likely_causes?: string[]; evidence_limitations?: string[]; flags?: Flag[]; difficulty_index?: number; point_biserial?: number; unique_students?: number };
          const needsAdmin = r.significance === "major" && !fullAdmin;
          return (
            <Card key={r.id} title={<span className="row" style={{ gap: 8 }}><Badge tone={r.origin === "ai" ? "info" : "neutral"} size="sm">{r.origin === "ai" ? `AI (${r.ai_model})` : "กฎสถิติ"}</Badge>{ACTION_LABELS[r.action as RuleAction]}{r.proposed_difficulty && v ? ` D${v.difficulty} → D${r.proposed_difficulty}` : ""}</span>}
              subtitle={`${r.significance === "major" ? "การเปลี่ยนแปลงสำคัญ (ต้องให้ admin อนุมัติ)" : "การเปลี่ยนแปลงเล็กน้อย"} · ${thDateTime(r.created_at)}`}
              action={v && <Link href={`/admin/questions/q/${v.id}`} className="sc-body-sm">เปิดข้อสอบ</Link>}>
              <p style={{ margin: 0 }}>{r.rationale}</p>
              {v && (
                <div className="qb-compare">
                  <Card variant="muted" title={`ปัจจุบัน v${v.version}`}><QuestionPreview q={{ ...v, choices: v.choices as Choice[] }} /></Card>
                  {p ? <Card variant="muted" title={<span className="row" style={{ gap: 8 }}>ฉบับเสนอ v{p.version} <StatusPill status={p.status} /></span>}><QuestionPreview q={{ ...p, choices: p.choices as Choice[] }} /><Link className="sc-body-sm" href={`/admin/questions/q/${p.id}`}>ดูผลการตรวจของฉบับนี้</Link></Card>
                    : r.proposed_difficulty ? <Card variant="muted" title="ฉบับเสนอ"><p className="sc-body-sm" style={{ margin: 0 }}>เนื้อหาเดิม เปลี่ยนเฉพาะระดับความยากเป็น D{r.proposed_difficulty} (สร้างเป็นเวอร์ชันใหม่ เมื่ออนุมัติ)</p></Card>
                    : null}
                </div>
              )}
              <details>
                <summary className="sc-body-sm">ทำไมระบบเสนอแบบนี้</summary>
                <div className="stack-sm" style={{ marginTop: 8 }}>
                  {!!ev.likely_causes?.length && <div className="sc-body-sm"><strong>สาเหตุที่เป็นไปได้:</strong><ul style={{ margin: 0, paddingLeft: 18 }}>{ev.likely_causes.map((c) => <li key={c}>{c}</li>)}</ul></div>}
                  {!!ev.evidence_limitations?.length && <div className="sc-body-sm sc-muted"><strong>ข้อจำกัดของหลักฐาน:</strong><ul style={{ margin: 0, paddingLeft: 18 }}>{ev.evidence_limitations.map((c) => <li key={c}>{c}</li>)}</ul></div>}
              <p className="sc-body-sm" style={{ margin: 0 }}>หลักฐาน: ตอบถูก {pct(ev.difficulty_index)} · point-biserial {ev.point_biserial ?? "–"} · นักเรียน {ev.unique_students ?? "–"} คน · {(ev.flags ?? []).map((f) => FLAG_LABELS[f]).join(", ")}</p>
                  {s && <StatsTable s={s} choices={(v?.choices ?? []) as Choice[]} correct={v?.correct_choice ?? ""} />}
                </div>
              </details>
              <ActionForm action={decideRecommendationAction} className="stack-sm">
                <input type="hidden" name="rec_id" value={r.id} />
                <Field label="หมายเหตุของผู้ตัดสิน" htmlFor={`n_${r.id}`} name="note" optional><TextInput id={`n_${r.id}`} name="note" maxLength={300} /></Field>
                <FormMessage />
                <div className="inline-form">
                  <SubmitButton size="sm" name="decision" value="approve" disabled={needsAdmin} pendingText="กำลังบันทึก">{["rewrite_wording", "improve_choices", "fix_answer_key", "replace", "adjust_difficulty"].includes(r.action) ? "อนุมัติและเผยแพร่เวอร์ชันใหม่" : r.action === "retire" ? "อนุมัติและเลิกใช้" : "รับทราบ/อนุมัติ"}</SubmitButton>
                  <SubmitButton size="sm" variant="outline" name="decision" value="reject">ปฏิเสธ</SubmitButton>
                </div>
                {needsAdmin && <span className="sc-body-sm sc-muted">ผู้ตรวจปฏิเสธได้ แต่การอนุมัติการเปลี่ยนแปลงสำคัญต้องเป็น admin</span>}
              </ActionForm>
            </Card>
          );
        })}
      </section>

      <Card title={`ข้อที่ข้อมูลพอให้ปรับปรุง (${eligible.length})`} subtitle="กด “ขอข้อเสนอจาก AI” ถ้าอยากให้ AI ช่วยดูว่าควรแก้ข้อนั้นอย่างไร">
        {!eligible.length ? <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีข้อที่ข้อมูลพอ ระบบจะไม่ปรับเทียบจนกว่าจะถึงเกณฑ์</p> : (
          <div className="sc-table-wrap"><table className="sc-table">
            <thead><tr><th>ข้อสอบ</th><th>ระดับข้อมูล</th><th>นักเรียน</th><th>ตอบถูก</th><th>r<sub>pb</sub></th><th>สัญญาณ</th><th></th></tr></thead>
            <tbody>{eligible.map((s) => {
              const v = vById.get(s.question_version_id);
              return (
                <tr key={s.id}>
                  <td style={{ maxWidth: 320 }}><Link href={`/admin/questions/q/${s.question_version_id}`}>{v?.prompt.slice(0, 90)}</Link> <span className="sc-muted sc-body-sm">D{v?.difficulty} · {s.mode === "standardized" ? "มาตรฐาน" : "ฝึก"}</span></td>
                  <td className="sc-body-sm">{TIER_LABELS[s.sample_tier as Tier]}</td>
                  <td>{s.unique_students}</td>
                  <td>{pct(s.difficulty_index)}</td>
                  <td>{s.point_biserial ?? "–"}</td>
                  <td className="sc-body-sm">{(s.flags as Flag[]).map((f) => FLAG_LABELS[f]).join(", ") || "ไม่มี"}</td>
                  <td>{aiDone.has(s.id) ? <span className="sc-body-sm sc-muted">วิเคราะห์แล้ว</span> : (
                    <ActionForm action={aiRecommendationAction}><input type="hidden" name="stats_id" value={s.id} /><SubmitButton size="sm" variant="outline" pendingText="กำลังวิเคราะห์">ขอข้อเสนอจาก AI</SubmitButton><FormMessage /></ActionForm>
                  )}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </Card>

      {!!preliminary.length && (
        <Card title={`ข้อที่ข้อมูลยังน้อย (${preliminary.length})`} subtitle="ดูแนวโน้มได้ แต่ยังไม่ใช้ปรับข้อสอบ">
          <div className="stack-sm">{preliminary.slice(0, 30).map((s) => <span key={s.id} className="sc-body-sm"><Link href={`/admin/questions/q/${s.question_version_id}`}>{vById.get(s.question_version_id)?.prompt.slice(0, 80)}</Link> · {s.unique_students} คน · ตอบถูก {pct(s.difficulty_index)}</span>)}</div>
        </Card>
      )}

      <Card title="การตัดสินล่าสุด">
        {!decided.length ? <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มี</p> : decided.map((r) => (
          <p key={r.id} className="sc-body-sm" style={{ margin: 0 }}>{thDateTime(r.decided_at ?? r.created_at)} · {ACTION_LABELS[r.action as RuleAction]} · <Badge size="sm" tone={r.status === "approved" ? "success" : r.status === "rejected" ? "error" : "neutral"}>{r.status === "approved" ? "อนุมัติ" : r.status === "rejected" ? "ปฏิเสธ" : "ถูกแทนที่"}</Badge> <Link href={`/admin/questions/q/${r.question_version_id}`}>ข้อสอบ</Link></p>
        ))}
      </Card>
      <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>การอนุมัติจะสร้างเวอร์ชันใหม่สำหรับแบบประเมินครั้งถัดไป เวอร์ชันเดิม คำตอบเดิม และคะแนนเดิมของนักเรียนยังอยู่เหมือนเดิม</p>
    </Page>
  );
}
