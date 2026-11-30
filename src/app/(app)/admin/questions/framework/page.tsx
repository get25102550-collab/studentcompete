import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth";
import { bankReady, getSettings, requireReviewer } from "@/lib/question-bank/db";
import { frameworkCoverage } from "@/lib/question-bank/calibration-service";
import { getCatalog } from "@/lib/data/skills";
import { thDateTime } from "@/lib/format";
import { Badge, Card } from "@/components/ui/core";
import { ActionForm, Checkbox, Field, FormMessage, Select, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { createBlueprintAction, createObjectiveAction, toggleBlueprintAction, toggleObjectiveAction, updateSettingsAction } from "../actions";
import { LEVEL_OPTIONS, NotReady, QbTabs, pct } from "../shared";

export const metadata: Metadata = { title: "กรอบสมรรถนะและ blueprint" };

export default async function FrameworkPage() {
  await requireReviewer();
  const header = <PageHeader title="กรอบสมรรถนะ ขอบเขต และ blueprint" description="ขอบเขตเนื้อหาและโครงสร้างแบบประเมินเปลี่ยนได้โดยผู้ดูแลเท่านั้น ทุกการเปลี่ยนแปลงสร้างเวอร์ชันใหม่และบันทึกประวัติ ไม่มีการปรับกรอบอัตโนมัติจากคำตอบของนักเรียน" />;
  if (!(await bankReady())) return <Page>{header}<NotReady /></Page>;
  const admin = createAdminClient();
  const fullAdmin = await isAdmin();
  const { skills, byId } = await getCatalog();
  const settings = await getSettings(admin);
  const [coverage, { data: objectives }, { data: blueprints }, { data: rubrics }, { data: logs }] = await Promise.all([
    frameworkCoverage(admin, settings.preliminary_from),
    admin.from("learning_objectives").select("*").order("skill_id").order("proficiency_level").order("code").order("version"),
    admin.from("assessment_blueprints").select("*").order("skill_id").order("proficiency_level").order("mode").order("version", { ascending: false }),
    admin.from("rubric_versions").select("id,skill_id,version,is_current,effective_from").order("skill_id"),
    admin.from("calibration_audit_logs").select("created_at,action,entity,entity_id,actor_id").order("created_at", { ascending: false }).limit(25),
  ]);
  const skillOptions = skills.map((s) => ({ value: s.id, label: s.name_th }));
  const activeObjs = (objectives ?? []).filter((o) => o.is_active);

  return (
    <Page>
      {header}
      <QbTabs active="framework" />

      <Card title="ความครอบคลุมของจุดประสงค์การเรียนรู้" subtitle={`จำนวนข้อที่ใช้งานได้ต่อระดับความยาก และอัตราตอบถูกเฉลี่ย (แสดงเมื่อมีนักเรียนอย่างน้อย ${settings.preliminary_from} คน)`}>
        <div className="sc-table-wrap"><table className="sc-table">
          <thead><tr><th>ทักษะ / ระดับ</th><th>จุดประสงค์</th><th>D1</th><th>D2</th><th>D3</th><th>D4</th><th>D5</th><th>รอตรวจ</th><th>นักเรียน</th><th>ตอบถูก</th><th>ข้อสังเกต</th></tr></thead>
          <tbody>{coverage.map((c) => (
            <tr key={c.objectiveId}>
              <td className="sc-body-sm">{byId.get(c.skillId)?.name_th} · L{c.level}</td>
              <td className="sc-body-sm">{c.code} {c.subskill}</td>
              {c.approvedByDifficulty.map((n, i) => <td key={i} style={{ color: n ? undefined : "var(--color-error-text)" }}>{n}</td>)}
              <td>{c.pending}</td><td>{c.uniqueStudents}</td><td>{pct(c.accuracy)}</td>
              <td className="sc-body-sm">{c.notes.join(" · ") || "–"}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </Card>

      <Card title="Blueprint ของแบบประเมิน" subtitle="แบบมาตรฐาน: ทุกคนได้จำนวนข้อต่อระดับความยากเท่ากัน และครอบคลุมจุดประสงค์ใกล้เคียงกัน · แบบฝึก: ปรับความยากตามคำตอบ ไม่ให้ระดับทักษะ">
        <div className="sc-table-wrap"><table className="sc-table">
          <thead><tr><th>ทักษะ / ระดับ</th><th>ชื่อ</th><th>โหมด</th><th>v</th><th>D1-D5</th><th>ผ่าน</th><th>จุดประสงค์</th><th>สถานะ</th><th></th></tr></thead>
          <tbody>{(blueprints ?? []).map((b) => {
            const d = b.difficulty_distribution as Record<string, number>;
            return (
              <tr key={b.id}>
                <td className="sc-body-sm">{byId.get(b.skill_id)?.name_th} · L{b.proficiency_level}</td>
                <td className="sc-body-sm">{b.title}</td>
                <td><Badge size="sm" tone={b.mode === "standardized" ? "navy" : "info"}>{b.mode === "standardized" ? "มาตรฐาน" : "ฝึก"}</Badge></td>
                <td>{b.version}</td>
                <td className="sc-body-sm">{[1, 2, 3, 4, 5].map((k) => d[String(k)] ?? 0).join(" / ")} = {b.total_questions}</td>
                <td>{b.mode === "standardized" ? `${b.pass_pct}%` : "–"}</td>
                <td className="sc-body-sm">{b.objective_ids.length ? b.objective_ids.map((id) => (objectives ?? []).find((o) => o.id === id)?.code ?? id).join(", ") : "ทุกจุดประสงค์ของระดับนี้"}</td>
                <td>{b.is_active ? <Badge size="sm" tone="success">ใช้งาน</Badge> : <Badge size="sm">ปิด/เวอร์ชันเก่า</Badge>}</td>
                <td>{fullAdmin && <form action={toggleBlueprintAction}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="active" value={b.is_active ? "0" : "1"} /><button className="sc-btn sc-btn--ghost sc-btn--sm" type="submit">{b.is_active ? "ปิด" : "เปิด"}</button></form>}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
        {fullAdmin && (
          <details>
            <summary className="sc-body-sm">สร้าง blueprint ใหม่ (หรือเวอร์ชันใหม่ของทักษะ + ระดับ + โหมดเดิม)</summary>
            <ActionForm action={createBlueprintAction} className="stack-sm" style={{ marginTop: 12 }}>
              <div className="inline-form" style={{ flexWrap: "wrap" }}>
                <Field label="ทักษะ" htmlFor="bp_skill" name="skill_id" required><Select id="bp_skill" name="skill_id" options={skillOptions} placeholder="เลือก" /></Field>
                <Field label="ระดับ" htmlFor="bp_level" name="proficiency_level" required><Select id="bp_level" name="proficiency_level" options={LEVEL_OPTIONS} /></Field>
                <Field label="โหมด" htmlFor="bp_mode" name="mode" required><Select id="bp_mode" name="mode" options={[{ value: "standardized", label: "มาตรฐาน" }, { value: "practice", label: "ฝึกแบบปรับระดับ" }]} /></Field>
              </div>
              <Field label="ชื่อที่นักเรียนเห็น" htmlFor="bp_title" name="title" required><TextInput id="bp_title" name="title" maxLength={160} /></Field>
              <div className="inline-form" style={{ flexWrap: "wrap" }}>
                {[1, 2, 3, 4, 5].map((d) => <Field key={d} label={`D${d}`} htmlFor={`bp_d${d}`} name={`d${d}`}><TextInput id={`bp_d${d}`} name={`d${d}`} type="number" min={0} max={30} defaultValue={[4, 5, 5, 4, 2][d - 1]} style={{ width: 70 }} /></Field>)}
              </div>
              <div className="inline-form" style={{ flexWrap: "wrap" }}>
                <Field label="เกณฑ์ผ่าน (%)" htmlFor="bp_pass" name="pass_pct"><TextInput id="bp_pass" name="pass_pct" type="number" min={30} max={100} defaultValue={70} style={{ width: 90 }} /></Field>
                <Field label="เวลา (นาที)" htmlFor="bp_time" name="time_limit_minutes" optional><TextInput id="bp_time" name="time_limit_minutes" type="number" min={1} max={180} style={{ width: 90 }} /></Field>
                <Field label="ไม่ให้ข้อซ้ำภายใน (วัน)" htmlFor="bp_rep" name="repeat_window_days"><TextInput id="bp_rep" name="repeat_window_days" type="number" min={0} max={3650} defaultValue={90} style={{ width: 90 }} /></Field>
              </div>
              <fieldset className="stack-sm" style={{ border: 0, padding: 0 }}>
                <legend className="sc-body-sm">จุดประสงค์ที่ต้องครอบคลุม (ไม่เลือก = ทุกจุดประสงค์ของทักษะและระดับนี้)</legend>
                {activeObjs.map((o) => <Checkbox key={o.id} name="objective_ids" value={o.id} label={`${byId.get(o.skill_id)?.name_th} L${o.proficiency_level} · ${o.code} ${o.subskill_name_th}`} />)}
              </fieldset>
              <FormMessage />
              <div><SubmitButton size="sm">บันทึก blueprint</SubmitButton></div>
            </ActionForm>
          </details>
        )}
      </Card>

      <Card title="จุดประสงค์การเรียนรู้และขอบเขตเนื้อหา" subtitle="AI ออกข้อสอบได้เฉพาะหัวข้อที่อนุญาต การแก้ขอบเขตต้องสร้างเวอร์ชันใหม่ ข้อสอบเดิมยังผูกกับขอบเขตเดิม">
        <div className="sc-table-wrap"><table className="sc-table">
          <thead><tr><th>รหัส</th><th>ทักษะ / ระดับ</th><th>ทักษะย่อย</th><th>หัวข้อที่อนุญาต</th><th>นอกขอบเขต</th><th>v</th><th></th></tr></thead>
          <tbody>{(objectives ?? []).map((o) => (
            <tr key={o.id} style={{ opacity: o.is_active ? 1 : 0.55 }}>
              <td className="sc-body-sm"><strong>{o.code}</strong></td>
              <td className="sc-body-sm">{byId.get(o.skill_id)?.name_th} · L{o.proficiency_level}</td>
              <td className="sc-body-sm">{o.subskill_name_th}<br /><span className="sc-muted">{o.description_th}</span></td>
              <td className="sc-body-sm">{o.allowed_topics.join(", ")}</td>
              <td className="sc-body-sm">{o.excluded_topics.join(", ")}</td>
              <td>{o.version}</td>
              <td>{fullAdmin && <form action={toggleObjectiveAction}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="active" value={o.is_active ? "0" : "1"} /><button className="sc-btn sc-btn--ghost sc-btn--sm" type="submit">{o.is_active ? "ปิด" : "เปิด"}</button></form>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {fullAdmin && (
          <details>
            <summary className="sc-body-sm">เพิ่มจุดประสงค์ หรือสร้างเวอร์ชันใหม่ของจุดประสงค์เดิม</summary>
            <ActionForm action={createObjectiveAction} className="stack-sm" style={{ marginTop: 12 }}>
              <div className="inline-form" style={{ flexWrap: "wrap" }}>
                <Field label="ทักษะ" htmlFor="o_skill" name="skill_id" required><Select id="o_skill" name="skill_id" options={skillOptions} placeholder="เลือก" /></Field>
                <Field label="ระดับ" htmlFor="o_level" name="proficiency_level" required><Select id="o_level" name="proficiency_level" options={LEVEL_OPTIONS} /></Field>
                <Field label="แทนที่เวอร์ชันเดิม" htmlFor="o_sup" name="supersedes_id" optional><Select id="o_sup" name="supersedes_id" placeholder="ไม่ใช่ (สร้างใหม่)" options={activeObjs.map((o) => ({ value: o.id, label: `${o.code} v${o.version}` }))} /></Field>
              </div>
              <div className="inline-form" style={{ flexWrap: "wrap" }}>
                <Field label="รหัสจุดประสงค์" htmlFor="o_code" name="code" required hint="เช่น PY2.LOOP (เวอร์ชันใหม่ใช้รหัสเดิม)"><TextInput id="o_code" name="code" maxLength={40} /></Field>
                <Field label="รหัสทักษะย่อย" htmlFor="o_sub" name="subskill_code" required hint="เช่น loops"><TextInput id="o_sub" name="subskill_code" maxLength={40} /></Field>
                <Field label="ชื่อทักษะย่อย" htmlFor="o_subn" name="subskill_name_th" required><TextInput id="o_subn" name="subskill_name_th" maxLength={120} /></Field>
              </div>
              <Field label="จุดประสงค์การเรียนรู้" htmlFor="o_desc" name="description_th" required><Textarea id="o_desc" name="description_th" rows={2} maxLength={600} /></Field>
              <Field label="หัวข้อที่อนุญาต (บรรทัดละหัวข้อ)" htmlFor="o_allow" name="allowed_topics" required><Textarea id="o_allow" name="allowed_topics" rows={4} /></Field>
              <Field label="หัวข้อนอกขอบเขต (บรรทัดละหัวข้อ)" htmlFor="o_ex" name="excluded_topics" optional><Textarea id="o_ex" name="excluded_topics" rows={3} /></Field>
              <Field label="คำต้องห้าม (บรรทัดละคำ พบในข้อสอบเมื่อไรจะปฏิเสธทันที)" htmlFor="o_forb" name="forbidden_terms" optional hint="เช่น class , def , import (ใส่ช่องว่างท้ายคำเพื่อไม่ให้ชนคำอื่น)"><Textarea id="o_forb" name="forbidden_terms" rows={3} /></Field>
              <FormMessage />
              <div><SubmitButton size="sm">บันทึกจุดประสงค์</SubmitButton></div>
            </ActionForm>
          </details>
        )}
      </Card>

      <Card title="เวอร์ชันของ rubric" subtitle="rubric ใช้กำหนดความหมายของแต่ละระดับ แก้ไม่ได้ ต้องสร้างเวอร์ชันใหม่ด้วย SQL โดยผู้เชี่ยวชาญ">
        <div className="stack-sm">{(rubrics ?? []).map((r) => <span key={r.id} className="sc-body-sm">{byId.get(r.skill_id)?.name_th} · v{r.version}{r.is_current ? " (ใช้อยู่)" : ""} · มีผลตั้งแต่ {thDateTime(r.effective_from)}</span>)}</div>
      </Card>

      <Card title="เกณฑ์การปรับเทียบ">
        <ActionForm action={updateSettingsAction} className="stack-sm">
          <div className="inline-form" style={{ flexWrap: "wrap" }}>
            <Field label="เบื้องต้น ตั้งแต่ (คน)" htmlFor="s1" name="preliminary_from"><TextInput id="s1" name="preliminary_from" type="number" defaultValue={settings.preliminary_from} style={{ width: 90 }} disabled={!fullAdmin} /></Field>
            <Field label="พร้อมปรับเทียบ ตั้งแต่" htmlFor="s2" name="candidate_from"><TextInput id="s2" name="candidate_from" type="number" defaultValue={settings.candidate_from} style={{ width: 90 }} disabled={!fullAdmin} /></Field>
            <Field label="เชื่อถือได้มากขึ้น ตั้งแต่" htmlFor="s3" name="reliable_from"><TextInput id="s3" name="reliable_from" type="number" defaultValue={settings.reliable_from} style={{ width: 90 }} disabled={!fullAdmin} /></Field>
            <Field label="สัดส่วนนักเรียนต่างคนขั้นต่ำ" htmlFor="s4" name="min_unique_ratio"><TextInput id="s4" name="min_unique_ratio" type="number" step="0.05" min={0.1} max={1} defaultValue={settings.min_unique_ratio} style={{ width: 90 }} disabled={!fullAdmin} /></Field>
          </div>
          <Checkbox name="auto_approve_validated" defaultChecked={settings.auto_approve_validated} disabled={!fullAdmin} label="อนุมัติข้อสอบใหม่ที่ผ่านการตรวจครบทุกขั้นโดยอัตโนมัติ" description="ปิดไว้เป็นค่าเริ่มต้น: ทุกข้อต้องให้คนอนุมัติ ข้อที่ต้องให้คนตรวจหรือฉบับปรับปรุงจากการปรับเทียบต้องให้คนอนุมัติเสมอ" />
          <FormMessage />
          {fullAdmin && <div><SubmitButton size="sm" variant="outline">บันทึกเกณฑ์</SubmitButton></div>}
        </ActionForm>
      </Card>

      <Card title="บันทึกการเปลี่ยนแปลงล่าสุด" subtitle="แก้หรือลบไม่ได้">
        <div className="stack-sm">{(logs ?? []).map((l, i) => <span key={i} className="sc-body-sm">{thDateTime(l.created_at)} · {l.action} · {l.entity} {l.entity_id?.slice(0, 8)}{l.actor_id ? "" : " · ระบบ"}</span>)}</div>
      </Card>
    </Page>
  );
}
