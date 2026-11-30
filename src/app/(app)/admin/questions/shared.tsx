import { LinkTabs, Badge, type Tone } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { STATUS_LABELS, type Choice } from "@/lib/question-bank/types";
import { FLAG_LABELS, TIER_LABELS, type Flag, type Tier } from "@/lib/question-bank/stats";

export function QbTabs({ active }: { active: string }) {
  return (
    <LinkTabs active={active} tabs={[
      { id: "overview", href: "/admin/questions", label: "1. ภาพรวม" },
      { id: "generate", href: "/admin/questions/generate", label: "2. สร้างข้อสอบ" },
      { id: "bank", href: "/admin/questions/bank", label: "3. ตรวจและอนุมัติ" },
      { id: "calibration", href: "/admin/questions/calibration", label: "4. ปรับปรุงจากผลจริง" },
      { id: "framework", href: "/admin/questions/framework", label: "ตั้งค่าขอบเขต" },
    ]} />
  );
}

export function NotReady() {
  return (
    <Alert tone="warning" title="ยังไม่ได้ติดตั้งคลังข้อสอบในฐานข้อมูล">
      รันไฟล์ SQL <code>20261130000013_question_bank.sql</code> ใน Supabase SQL Editor ก่อน แล้วรีเฟรชหน้านี้ ส่วนอื่นของเว็บทำงานตามปกติ
    </Alert>
  );
}

const STATUS_TONE: Record<string, Tone> = { approved: "success", validated: "info", needs_review: "warning", rejected: "error", draft: "neutral", superseded: "outline", retired: "neutral" };
export function StatusPill({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "neutral"} size="sm">{STATUS_LABELS[status] ?? status}</Badge>;
}

export function DPill({ d }: { d: number }) {
  return <Badge tone="navy" size="sm">D{d}</Badge>;
}

export const pct = (x: number | null | undefined, digits = 0) => (x == null ? "–" : `${(Number(x) * 100).toFixed(digits)}%`);
export const secs = (ms: number | null | undefined) => (ms == null ? "–" : `${Math.round(ms / 1000)} วิ`);
export const LEVEL_OPTIONS = [1, 2, 3, 4].map((l) => ({ value: l, label: `ระดับ ${l}` }));
export const DIFF_OPTIONS = [1, 2, 3, 4, 5].map((d) => ({ value: d, label: `D${d}` }));

export function QuestionPreview({ q }: { q: { prompt: string; code: string | null; choices: { id: string; text: string }[]; correct_choice: string; explanation: string; difficulty: number } }) {
  return (
    <div className="stack-sm">
      <div className="row"><DPill d={q.difficulty} /></div>
      <p style={{ margin: 0, fontWeight: 600 }}>{q.prompt}</p>
      {q.code && <pre className="code-block">{q.code}</pre>}
      {q.choices.map((c) => (
        <div key={c.id} className={c.id === q.correct_choice ? "qb-choice qb-choice--key" : "qb-choice"}>
          <strong>{c.id.toUpperCase()}.</strong><span>{c.text}</span>{c.id === q.correct_choice && <span className="sc-body-sm" style={{ marginLeft: "auto" }}>เฉลย</span>}
        </div>
      ))}
      <p className="sc-body-sm" style={{ margin: 0 }}><strong>คำอธิบาย:</strong> {q.explanation}</p>
    </div>
  );
}

export function StatsTable({ s, choices, correct }: { s: { sample_tier: string; valid_responses: number; unique_students: number; total_responses: number; skipped: number; difficulty_index: number | null; point_biserial: number | null; upper_lower_index: number | null; mean_ms: number | null; median_ms: number | null; p25_ms: number | null; p75_ms: number | null; distractors: unknown; flags: string[]; limitations: string[]; student_levels: unknown }; choices: Choice[]; correct: string }) {
  const d = s.distractors as Record<string, { n: number; upper: number; lower: number }>;
  const lv = s.student_levels as Record<string, number>;
  return (
    <div className="stack-sm">
      <div className="row" style={{ flexWrap: "wrap", gap: 8 }}><Badge size="sm" tone={s.sample_tier === "insufficient" ? "neutral" : s.sample_tier === "preliminary" ? "warning" : "success"}>{TIER_LABELS[s.sample_tier as Tier]}</Badge></div>
      <div className="sc-table-wrap"><table className="sc-table"><tbody>
        <tr><td>คำตอบที่ใช้ได้ / ทั้งหมด</td><td>{s.valid_responses} / {s.total_responses} (ข้าม {s.skipped})</td></tr>
        <tr><td>นักเรียนต่างคน</td><td>{s.unique_students}</td></tr>
        <tr><td>Difficulty index (สัดส่วนตอบถูก)</td><td>{pct(s.difficulty_index)}</td></tr>
        <tr><td>Point-biserial</td><td>{s.point_biserial ?? "–"}</td></tr>
        <tr><td>ดัชนีกลุ่มสูง-กลุ่มต่ำ (27%)</td><td>{s.upper_lower_index ?? "–"}</td></tr>
        <tr><td>เวลาตอบ เฉลี่ย / มัธยฐาน (P25-P75)</td><td>{secs(s.mean_ms)} / {secs(s.median_ms)} ({secs(s.p25_ms)}-{secs(s.p75_ms)})</td></tr>
        <tr><td>ระดับของผู้ตอบ</td><td>{Object.entries(lv).map(([k, n]) => `${k === "none" ? "ยังไม่ประเมิน" : `L${k}`}: ${n}`).join(" · ") || "–"}</td></tr>
      </tbody></table></div>
      <div className="sc-table-wrap"><table className="sc-table">
        <thead><tr><th>ตัวเลือก</th><th>เลือก</th><th>กลุ่มสูง</th><th>กลุ่มต่ำ</th></tr></thead>
        <tbody>{choices.map((c) => <tr key={c.id}><td>{c.id.toUpperCase()}{c.id === correct ? " (เฉลย)" : ""}</td><td>{d[c.id]?.n ?? 0}</td><td>{d[c.id]?.upper ?? 0}</td><td>{d[c.id]?.lower ?? 0}</td></tr>)}</tbody>
      </table></div>
      {!!s.flags.length && <ul className="sc-body-sm" style={{ margin: 0, paddingLeft: 18 }}>{s.flags.map((f) => <li key={f}>{FLAG_LABELS[f as Flag] ?? f}</li>)}</ul>}
      <ul className="sc-body-sm sc-muted" style={{ margin: 0, paddingLeft: 18 }}>{s.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  );
}
