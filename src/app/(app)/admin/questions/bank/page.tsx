import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { bankReady, requireReviewer } from "@/lib/question-bank/db";
import { getCatalog } from "@/lib/data/skills";
import { Card } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { ActionForm, FormMessage, SubmitButton } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { bulkApproveAction } from "../actions";
import { DPill, NotReady, QbTabs, StatusPill } from "../shared";

export const metadata: Metadata = { title: "คลังข้อสอบ" };

type SP = { skill?: string; level?: string; d?: string; status?: string; objective?: string; q?: string };

export default async function BankPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireReviewer();
  const sp = await searchParams;
  const header = <PageHeader title="ตรวจและอนุมัติข้อสอบ" description="นักเรียนเห็นเฉพาะข้อที่อนุมัติแล้ว ถ้าต้องแก้ข้อไหน ระบบจะเก็บฉบับเดิมไว้และสร้างฉบับใหม่ให้อนุมัติอีกครั้ง" />;
  if (!(await bankReady())) return <Page>{header}<NotReady /></Page>;
  const admin = createAdminClient();
  const { skills } = await getCatalog();
  const { data: objectives } = await admin.from("learning_objectives").select("id,code,skill_id,proficiency_level,subskill_name_th,is_active").order("code");

  let bq = admin.from("question_bank").select("id,skill_id,objective_id,proficiency_level,current_version_id,is_retired");
  if (sp.skill) bq = bq.eq("skill_id", Number(sp.skill));
  if (sp.level) bq = bq.eq("proficiency_level", Number(sp.level));
  if (sp.objective) bq = bq.eq("objective_id", Number(sp.objective));
  const { data: bank } = await bq.order("created_at", { ascending: false }).limit(2000);
  const bankById = new Map((bank ?? []).map((b) => [b.id, b]));
  const ids = [...bankById.keys()];
  let rows: { id: string; question_id: string; version: number; prompt: string; difficulty: number; status: string; source: string; created_at: string }[] = [];
  for (let i = 0; i < ids.length && rows.length < 300; i += 100) {
    let vq = admin.from("question_versions").select("id,question_id,version,prompt,difficulty,status,source,created_at").in("question_id", ids.slice(i, i + 100));
    if (sp.d) vq = vq.eq("difficulty", Number(sp.d));
    if (sp.status === "pending") vq = vq.in("status", ["validated", "needs_review"]); else if (sp.status) vq = vq.eq("status", sp.status);
    if (sp.q) vq = vq.ilike("prompt", `%${sp.q.replace(/[%_]/g, "")}%`);
    const { data } = await vq.order("created_at", { ascending: false }).limit(300);
    rows = rows.concat(data ?? []);
  }
  rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const oById = new Map((objectives ?? []).map((o) => [o.id, o]));
  const sById = new Map(skills.map((s) => [s.id, s]));

  return (
    <Page>
      {header}
      <QbTabs active="bank" />
      <Card padding="compact">
        <form className="inline-form qb-filter" style={{ flexWrap: "wrap", gap: 8 }}>
          <select name="skill" defaultValue={sp.skill ?? ""} aria-label="ทักษะ"><option value="">ทุกทักษะ</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.name_th}</option>)}</select>
          <select name="level" defaultValue={sp.level ?? ""} aria-label="ระดับ"><option value="">ทุกระดับ</option>{[1, 2, 3, 4].map((l) => <option key={l} value={l}>ระดับ {l}</option>)}</select>
          <select name="objective" defaultValue={sp.objective ?? ""} aria-label="ทักษะย่อย"><option value="">ทุกทักษะย่อย</option>{(objectives ?? []).map((o) => <option key={o.id} value={o.id}>{o.code} {o.subskill_name_th}{o.is_active ? "" : " (เวอร์ชันเก่า)"}</option>)}</select>
          <select name="d" defaultValue={sp.d ?? ""} aria-label="ความยาก"><option value="">ทุกความยาก</option>{[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>D{d}</option>)}</select>
          <select name="status" defaultValue={sp.status ?? ""} aria-label="สถานะ">
            <option value="">ทุกสถานะ</option><option value="pending">รอคนอนุมัติ (ทั้งหมด)</option><option value="needs_review">ต้องให้คนตรวจ</option><option value="validated">ผ่านการตรวจ รออนุมัติ</option><option value="approved">ใช้งานอยู่</option><option value="rejected">ไม่ผ่าน</option><option value="superseded">ถูกแทนที่</option><option value="retired">เลิกใช้</option>
          </select>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="ค้นหาในโจทย์" />
          <button className="sc-btn sc-btn--outline sc-btn--sm" type="submit">กรอง</button>
          <Link href="/admin/questions/bank" className="sc-body-sm">ล้าง</Link>
        </form>
      </Card>
      {!rows.length ? <EmptyState title="ไม่พบข้อสอบ" description="ลองเปลี่ยนตัวกรอง หรือสร้างข้อสอบด้วย AI" /> : (
        <ActionForm action={bulkApproveAction} className="stack">
          <div className="sc-table-wrap">
            <table className="sc-table">
              <thead><tr><th></th><th>โจทย์</th><th>ทักษะ / จุดประสงค์</th><th>ระดับ</th><th>ความยาก</th><th>สถานะ</th><th>ที่มา</th></tr></thead>
              <tbody>
                {rows.map((v) => {
                  const b = bankById.get(v.question_id)!;
                  const o = oById.get(b.objective_id);
                  const canApprove = v.status === "validated" || v.status === "needs_review";
                  return (
                    <tr key={v.id}>
                      <td>{canApprove && <input type="checkbox" name="version_ids" value={v.id} aria-label="เลือก" />}</td>
                      <td style={{ maxWidth: 460 }}><Link href={`/admin/questions/q/${v.id}`}>{v.prompt.slice(0, 140)}{v.prompt.length > 140 ? "…" : ""}</Link><div className="sc-body-sm sc-muted">v{v.version}{b.is_retired ? " · ข้อนี้เลิกใช้แล้ว" : b.current_version_id === v.id ? " · เวอร์ชันปัจจุบัน" : ""}</div></td>
                      <td className="sc-body-sm">{sById.get(b.skill_id)?.name_th}<br /><span className="sc-muted">{o?.code} {o?.subskill_name_th}</span></td>
                      <td>{b.proficiency_level}</td>
                      <td><DPill d={v.difficulty} /></td>
                      <td><StatusPill status={v.status} /></td>
                      <td className="sc-body-sm">{v.source === "ai" ? "AI" : v.source === "human" ? "คนแก้" : "ปรับเทียบ"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <FormMessage />
          <div className="row"><SubmitButton size="sm" variant="outline" pendingText="กำลังอนุมัติ">อนุมัติข้อที่เลือก</SubmitButton><span className="sc-body-sm sc-muted">อนุมัติได้เฉพาะข้อที่ไม่มีขั้นการตรวจที่ “ห้ามเผยแพร่” ควรเปิดดูข้อที่ “ต้องให้คนตรวจ” ก่อน</span></div>
        </ActionForm>
      )}
    </Page>
  );
}
