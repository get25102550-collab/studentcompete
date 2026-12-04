import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/gemini";
import { Badge, Button, Card } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import { AiButton } from "@/components/ai/ai-button";
import { kindProgress, listRewrites, remaining, rewritesReady, statusCounts, tableCounts } from "@/lib/thai-rewrite/service";
import { applyAllAction, applyOneAction, rejectOneAction, runKindAction, runRewriteAction, undoOneAction } from "./actions";

export const metadata: Metadata = { title: "ปรับภาษาไทยด้วย AI" };
// One run looks at as many items as fit in about 80 seconds.
export const maxDuration = 120;

const TABS = [
  { key: "pending", label: "รออนุมัติ" },
  { key: "applied", label: "ใช้แล้ว" },
  { key: "failed", label: "ไม่ผ่านการตรวจ" },
  { key: "rejected", label: "ไม่ได้ใช้" },
  { key: "undone", label: "ย้อนกลับแล้ว" },
  { key: "unchanged", label: "ไม่ต้องแก้" },
] as const;

const FIELD: Record<string, string> = { question: "ข้อสอบ", description: "รายละเอียด", eligibility_note: "เงื่อนไขผู้สมัคร", name_th: "ชื่อทักษะ", description_th: "คำอธิบายทักษะ", subskill_name_th: "ชื่อหัวข้อย่อย" };
const TABLE: Record<string, string> = { question_versions: "ข้อสอบ", competitions: "การแข่งขัน", camps: "ค่าย", skills: "ทักษะ", rubric_versions: "เกณฑ์ระดับ", learning_objectives: "จุดประสงค์การเรียนรู้" };
const fieldLabel = (f: string) => FIELD[f] ?? (/^(\d)\.(can_do|evidence)$/.test(f) ? `ระดับ ${f[0]} · ${f.endsWith("can_do") ? "สิ่งที่ทำได้" : "หลักฐาน"}` : f);

type V = { prompt: string; code: string | null; choices: unknown; correct_choice: string; explanation: string } | null;
function QuestionText({ v }: { v: V }) {
  if (!v) return <span className="sc-muted">-</span>;
  const choices = (v.choices as { id: string; text: string }[]) ?? [];
  return (
    <div className="stack-sm" data-no-translate>
      <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{v.prompt}</p>
      {v.code && <pre className="sc-body-sm" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{v.code}</pre>}
      <ul style={{ margin: 0, paddingLeft: 18 }}>{choices.map((c) => <li key={c.id}><strong>{c.id}{c.id === v.correct_choice ? " ✓" : ""}</strong> {c.text}</li>)}</ul>
      <p className="sc-body-sm sc-secondary" style={{ margin: 0, whiteSpace: "pre-wrap" }}>เฉลย: {v.explanation}</p>
    </div>
  );
}

export default async function ThaiRewritePage({ searchParams }: { searchParams: Promise<{ status?: string; type?: string; page?: string }> }) {
  await requireAdmin();
  const admin = createAdminClient();
  if (!(await rewritesReady(admin))) {
    return (
      <Page>
        <PageHeader title="ปรับภาษาไทยด้วย AI" />
        <Alert tone="warning" title="ยังไม่ได้ติดตั้ง">รัน SQL migration <code>20261205000031_thai_rewrites.sql</code> ในฐานข้อมูลก่อน หน้านี้จึงจะใช้งานได้</Alert>
      </Page>
    );
  }
  const sp = await searchParams;
  const status = TABS.some((t) => t.key === sp.status) ? sp.status! : "pending";
  const type = sp.type && sp.type in TABLE ? sp.type : null;
  const page = Math.max(0, Number(sp.page) || 0);
  const [counts, perTable, left, list, progress] = await Promise.all([statusCounts(admin), tableCounts(admin, status), remaining(admin), listRewrites(admin, status, type, page), kindProgress(admin)]);
  const href = (o: { status?: string; type?: string | null; page?: number }) => {
    const q = new URLSearchParams({ status: o.status ?? status });
    const t = o.type === undefined ? type : o.type;
    if (t) q.set("type", t);
    if (o.page) q.set("page", String(o.page));
    return `/admin/thai-rewrite?${q}`;
  };
  const pages = Math.ceil(list.count / 50);
  const leftTotal = left.questions + left.listings + left.skills;

  return (
    <Page>
      <PageHeader title="ปรับภาษาไทยด้วย AI" description="ให้ AI อ่านข้อความที่มีอยู่ (การแข่งขัน ค่าย ทักษะ เกณฑ์ระดับ ชื่อหัวข้อย่อย และข้อสอบ) แล้วเสนอสำนวนที่อ่านเป็นธรรมชาติขึ้น โดยไม่เปลี่ยนความหมาย ตัวเลข โค้ด หรือคำตอบ" />
      <Card title="สั่ง AI ตรวจ" subtitle={`ยังไม่ได้ตรวจ: การแข่งขันและค่าย ${left.listings} · ทักษะ เกณฑ์ระดับ และจุดประสงค์ ${left.skills} · ข้อสอบ ${left.questions} ข้อ`}>
        <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>แต่ละครั้งจะตรวจเท่าที่ทำได้ในประมาณ 1 นาที กดซ้ำจนครบ ฉบับที่ AI แก้จะรออนุมัติด้านล่าง ยังไม่ขึ้นเว็บจนกว่าจะกดใช้ ข้อสอบและเกณฑ์ระดับจะเป็นเวอร์ชันใหม่ ส่วนเวอร์ชันเดิมยังเก็บไว้ และย้อนกลับได้ทุกรายการ (เกณฑ์ระดับของทักษะหนึ่งจะใช้หรือย้อนกลับพร้อมกันทั้งชุด)</p>
        {aiConfigured()
          ? leftTotal > 0 && <AiButton action={runRewriteAction} variant="primary">{`ให้ AI ตรวจต่อ (เหลือ ${leftTotal} รายการ)`}</AiButton>
          : <Alert tone="warning">ยังไม่ได้ตั้งค่า AI บนเซิร์ฟเวอร์</Alert>}
        {leftTotal === 0 && <Badge tone="success">ตรวจครบทุกรายการแล้ว</Badge>}
      </Card>

      <Card title="ตรวจทีละประเภท" subtitle="ใช้เมื่อประเภทไหนยังอ่านแปลก AI จะตรวจเฉพาะประเภทนั้นแบบเข้มขึ้น">
        {Object.entries(TABLE).map(([t, label]) => {
          const pr = progress[t] ?? { total: 0, left: 0 };
          return (
            <div key={t} className="list-row">
              <div className="stack-sm" style={{ gap: 2 }}>
                <strong>{label}</strong>
                <span className="sc-body-sm sc-muted">{`ทั้งหมด ${pr.total} · ตรวจแล้ว ${pr.total - pr.left} · ยังไม่ได้ตรวจ ${pr.left}`}</span>
              </div>
              {aiConfigured() && pr.total > 0 && (
                <div className="inline-form">
                  {pr.left > 0 && <AiButton action={runKindAction.bind(null, t, false)}>ตรวจประเภทนี้</AiButton>}
                  {pr.left < pr.total && <AiButton action={runKindAction.bind(null, t, true)} variant="ghost">ตรวจซ้ำแบบเข้มขึ้น</AiButton>}
                </div>
              )}
            </div>
          );
        })}
        <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>“ตรวจซ้ำแบบเข้มขึ้น” จะอ่านรายการที่ AI เคยบอกว่าไม่ต้องแก้หรือไม่ผ่านการตรวจอีกครั้ง รายการที่รออนุมัติหรือใช้ไปแล้วไม่เปลี่ยน</p>
      </Card>

      <div className="inline-form" role="tablist">
        {TABS.map((t) => (
          <Link key={t.key} href={href({ status: t.key, type: null })} aria-current={t.key === status ? "page" : undefined}>
            <Badge tone={t.key === status ? "info" : "neutral"}>{`${t.label} (${counts[t.key] ?? 0})`}</Badge>
          </Link>
        ))}
      </div>

      <div className="inline-form" aria-label="ประเภทข้อมูล">
        <Link href={href({ type: null })} aria-current={!type ? "page" : undefined}><Badge size="sm" tone={!type ? "info" : "neutral"}>{`ทุกประเภท (${counts[status] ?? 0})`}</Badge></Link>
        {Object.entries(TABLE).filter(([t]) => perTable[t]).map(([t, label]) => (
          <Link key={t} href={href({ type: t })} aria-current={type === t ? "page" : undefined}><Badge size="sm" tone={type === t ? "info" : "neutral"}>{`${label} (${perTable[t]})`}</Badge></Link>
        ))}
      </div>

      {status === "pending" && (counts.pending ?? 0) > 0 && (
        <Card title={`รออนุมัติ ${counts.pending} รายการ`} subtitle="อ่านผ่าน ๆ แล้วกดใช้ทั้งหมด หรือเลือกเป็นรายการด้านล่าง (ใช้ทุกประเภท ไม่ใช่เฉพาะที่กรองอยู่)">
          <AiButton action={applyAllAction} variant="primary">{`ใช้ฉบับแก้ทั้งหมด (${counts.pending})`}</AiButton>
        </Card>
      )}

      {!list.rows.length ? <EmptyState title="ไม่มีรายการ" /> : list.rows.map((r) => (
        <Card key={r.id} title={<span className="inline-form"><Badge size="sm">{TABLE[r.target_table]}</Badge>{r.title || fieldLabel(r.field)}{r.title ? ` · ${fieldLabel(r.field)}` : ""}</span>}
          subtitle={r.note ?? undefined}
          action={
            status === "pending" ? (
              <div className="inline-form">
                <form action={applyOneAction}><input type="hidden" name="id" value={r.id} /><Button type="submit" size="sm">ใช้</Button></form>
                <form action={rejectOneAction}><input type="hidden" name="id" value={r.id} /><Button type="submit" size="sm" variant="ghost">ไม่ใช้</Button></form>
              </div>
            ) : status === "applied" ? (
              <form action={undoOneAction}><input type="hidden" name="id" value={r.id} /><Button type="submit" size="sm" variant="outline">ย้อนกลับ</Button></form>
            ) : null
          }>
          <div className="grid-2" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
            <div className="stack-sm"><span className="sc-overline">เดิม</span>
              {r.target_table === "question_versions" ? <QuestionText v={r.before} /> : <p data-no-translate style={{ margin: 0, whiteSpace: "pre-wrap" }}>{r.old_text}</p>}
            </div>
            {status !== "unchanged" && (
              <div className="stack-sm"><span className="sc-overline">ฉบับแก้</span>
                {r.target_table === "question_versions" ? <QuestionText v={r.after} /> : <p data-no-translate style={{ margin: 0, whiteSpace: "pre-wrap" }}>{r.new_text ?? "-"}</p>}
              </div>
            )}
          </div>
        </Card>
      ))}
      {pages > 1 && (
        <div className="inline-form">
          {page > 0 && <Link href={href({ page: page - 1 })}>ก่อนหน้า</Link>}
          <span className="sc-body-sm sc-muted">{`หน้า ${page + 1} จาก ${pages}`}</span>
          {page + 1 < pages && <Link href={href({ page: page + 1 })}>ถัดไป</Link>}
        </div>
      )}
    </Page>
  );
}
