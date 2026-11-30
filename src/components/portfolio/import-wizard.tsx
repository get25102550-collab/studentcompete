"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Save, Sparkles, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Badge, Button, Card } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, FieldMessage, Select, TextInput, Textarea } from "@/components/ui/forms";
import { CATEGORY_HINT, CATEGORY_LABEL, IMPORT_CATEGORIES, IMPORT_LIMITS, type ImportCategory, type ImportDraft } from "@/lib/portfolio-import";
import { analyzeImport, prepareImport, saveImported } from "@/app/(app)/portfolio/import/actions";

type Skill = { id: number; name_th: string };
type Row = ImportDraft & { keep: boolean };

const CAT_OPTS = IMPORT_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }));
const TITLE_LABEL: Record<ImportCategory, string> = { project: "ชื่อโครงงาน", competition: "ชื่อการแข่งขัน", achievement: "ชื่อการสอบแข่งขันหรือรางวัล", certificate: "ชื่อใบประกาศ", skill_evidence: "ชื่อหลักฐาน" };
const DATE_LABEL: Record<ImportCategory, string> = { project: "เริ่ม", competition: "วันที่แข่งขัน", achievement: "วันที่ได้รับ", certificate: "วันที่ออก", skill_evidence: "" };
const mb = (n: number) => (n / 1024 / 1024).toFixed(1);

export function ImportWizard({ skills }: { skills: Skill[] }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [stage, setStage] = useState<"idle" | "uploading" | "analyzing">("idle");
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPublic, setIsPublic] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [saving, startSave] = useTransition();
  const skillName = useMemo(() => new Map(skills.map((s) => [s.id, s.name_th])), [skills]);
  const busy = stage !== "idle";

  function pick(list: FileList | null) {
    setError("");
    const chosen = Array.from(list ?? []);
    if (chosen.length > IMPORT_LIMITS.maxFiles) { setError(`เลือกได้ไม่เกิน ${IMPORT_LIMITS.maxFiles} ไฟล์ต่อครั้ง`); return; }
    const bad = chosen.find((f) => !(IMPORT_LIMITS.types as readonly string[]).includes(f.type));
    if (bad) { setError(`ไฟล์ ${bad.name} ไม่รองรับ ใช้ได้เฉพาะ PDF, JPG, PNG หรือ WebP`); return; }
    const big = chosen.find((f) => f.size > IMPORT_LIMITS.maxFileBytes);
    if (big) { setError(`ไฟล์ ${big.name} ใหญ่เกิน 10 MB`); return; }
    if (chosen.reduce((s, f) => s + f.size, 0) > IMPORT_LIMITS.maxTotalBytes) { setError("ขนาดไฟล์รวมต้องไม่เกิน 14 MB ต่อครั้ง ลองแบ่งเป็นหลายรอบ"); return; }
    setFiles(chosen);
  }

  async function analyze() {
    if (!files.length) { setError("เลือกไฟล์อย่างน้อย 1 ไฟล์"); return; }
    setError(""); setNotes(""); setSavedCount(0); setErrors({});
    try {
      setStage("uploading");
      const prep = await prepareImport(files.map((f) => ({ name: f.name, size: f.size, type: f.type })));
      if (!prep.ok) { setError(prep.error); return; }
      const supabase = createClient();
      for (let i = 0; i < files.length; i++) {
        const { error: upErr } = await supabase.storage.from("portfolio").uploadToSignedUrl(prep.uploads[i].path, prep.uploads[i].token, files[i], { contentType: files[i].type });
        if (upErr) { setError("อัปโหลดไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง"); return; }
      }
      setStage("analyzing");
      const res = await analyzeImport(prep.uploads.map((u, i) => ({ path: u.path, name: files[i].name })));
      if (!res.ok) { setError(res.error); return; }
      setRows(res.drafts.map((d) => ({ ...d, keep: true })));
      setNotes(res.notes);
    } catch {
      setError("เกิดข้อผิดพลาด ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง");
    } finally {
      setStage("idle");
    }
  }

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);
  const kept = rows?.filter((r) => r.keep) ?? [];

  function save() {
    if (!kept.length) return;
    startSave(async () => {
      const res = await saveImported(kept.map((r) => { const d: Partial<Row> = { ...r }; delete d.keep; return d as ImportDraft; }), isPublic);
      if (!res.ok) { setError(res.error); return; }
      setErrors(res.errors);
      setSavedCount((n) => n + res.saved.length);
      setRows((rs) => rs?.filter((r) => !res.saved.includes(r.key)) ?? null);
      router.refresh();
    });
  }

  return (
    <div className="stack">
      <Card title="1. เลือกไฟล์พอร์ตโฟลิโอ" subtitle={`PDF หรือรูปภาพ สูงสุด ${IMPORT_LIMITS.maxFiles} ไฟล์ ไฟล์ละไม่เกิน 10 MB รวมไม่เกิน 14 MB`}>
        <div className="stack-sm">
          <Field label="ไฟล์" hint="ไฟล์ถูกส่งให้ AI อ่านแล้วลบทิ้งทันที ระบบไม่เก็บไฟล์นี้ไว้">
            <input type="file" className="sc-file" multiple accept={IMPORT_LIMITS.types.join(",")} disabled={busy} onChange={(e) => pick(e.target.files)} />
          </Field>
          {!!files.length && <p className="sc-body-sm sc-secondary" style={{ margin: 0 }} data-no-translate>{files.map((f) => `${f.name} (${mb(f.size)} MB)`).join(" · ")}</p>}
          {error && <FieldMessage tone="error">{error}</FieldMessage>}
          <div>
            <Button icon={stage === "idle" ? Sparkles : FileUp} loading={busy} disabled={busy || !files.length} onClick={analyze}>
              {stage === "uploading" ? "กำลังอัปโหลด" : stage === "analyzing" ? "AI กำลังอ่านไฟล์ (อาจใช้เวลาถึง 1 นาที)" : "ให้ AI วิเคราะห์"}
            </Button>
          </div>
        </div>
      </Card>

      {savedCount > 0 && <Alert tone="success" title={`บันทึกแล้ว ${savedCount} รายการ`}>ดูและแก้ไขได้ในแต่ละหมวดของพอร์ตโฟลิโอ</Alert>}

      {rows && (
        <Card title="2. ตรวจสอบก่อนบันทึก" subtitle="AI อาจอ่านผิดหรือจัดหมวดผิด แก้ไขหรือเอาเครื่องหมายออกจากรายการที่ไม่ต้องการ ระบบจะบันทึกเฉพาะรายการที่เลือก">
          <div className="stack">
            {notes && <Alert tone="info" title="หมายเหตุจาก AI"><span data-no-translate>{notes}</span></Alert>}
            {!rows.length && <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>{savedCount ? "บันทึกครบทุกรายการแล้ว" : "AI ไม่พบรายการที่นำเข้าได้ในไฟล์นี้"}</p>}
            {rows.map((r) => (
              <div key={r.key} className="sc-card sc-card--compact stack-sm" style={{ opacity: r.keep ? 1 : 0.6 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
                  <Checkbox checked={r.keep} onChange={(e) => update(r.key, { keep: e.target.checked })} label={<strong>บันทึกรายการนี้</strong>} />
                  <span className="inline-form">
                    {r.source && <Badge size="sm" tone="outline"><span data-no-translate>{r.source}</span></Badge>}
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setRows((rs) => rs?.filter((x) => x.key !== r.key) ?? null)}>ลบออก</Button>
                  </span>
                </div>
                <div className="grid-2">
                  <Field label="หมวด" hint={CATEGORY_HINT[r.category]}>
                    <Select options={CAT_OPTS} value={r.category} onChange={(e) => update(r.key, { category: e.target.value as ImportCategory })} />
                  </Field>
                  <Field label={TITLE_LABEL[r.category]} required>
                    <TextInput value={r.title} maxLength={160} onChange={(e) => update(r.key, { title: e.target.value })} />
                  </Field>
                </div>
                <div className="grid-2">
                  {r.category === "project" && <Field label="บทบาทของคุณ" optional><TextInput value={r.role} maxLength={120} onChange={(e) => update(r.key, { role: e.target.value })} /></Field>}
                  {r.category === "competition" && <Field label="ชื่อทีม" optional><TextInput value={r.team_name} maxLength={120} onChange={(e) => update(r.key, { team_name: e.target.value })} /></Field>}
                  {r.category === "competition" && <Field label="ผลการแข่งขัน" optional><TextInput value={r.result} maxLength={160} onChange={(e) => update(r.key, { result: e.target.value })} /></Field>}
                  {(r.category === "achievement" || r.category === "certificate") && (
                    <Field label={r.category === "certificate" ? "ผู้ออกใบประกาศ" : "ผู้จัด"} required={r.category === "certificate"} optional={r.category !== "certificate"}>
                      <TextInput value={r.organizer} maxLength={160} onChange={(e) => update(r.key, { organizer: e.target.value })} />
                    </Field>
                  )}
                  {r.category !== "skill_evidence" && <Field label={DATE_LABEL[r.category]} optional><TextInput type="date" value={r.start_date} onChange={(e) => update(r.key, { start_date: e.target.value })} /></Field>}
                  {r.category === "project" && <Field label="สิ้นสุด" optional><TextInput type="date" value={r.end_date} onChange={(e) => update(r.key, { end_date: e.target.value })} /></Field>}
                  {(r.category === "project" || r.category === "certificate" || r.category === "skill_evidence") && (
                    <Field label={r.category === "certificate" ? "ลิงก์ตรวจสอบใบประกาศ" : "ลิงก์"} optional><TextInput type="url" placeholder="https://" value={r.url} onChange={(e) => update(r.key, { url: e.target.value })} /></Field>
                  )}
                </div>
                {(r.category === "project" || r.category === "achievement" || r.category === "skill_evidence") && (
                  <Field label="รายละเอียด" optional><Textarea rows={2} value={r.description} onChange={(e) => update(r.key, { description: e.target.value })} /></Field>
                )}
                {r.category !== "achievement" && (
                  <Field label={r.category === "skill_evidence" ? "ทักษะ (เลือกอย่างน้อย 1)" : "ทักษะที่ใช้ (ไม่บังคับ)"}>
                    <Select placeholder="+ เพิ่มทักษะ" value="" options={skills.filter((s) => !r.skill_ids.includes(s.id)).map((s) => ({ value: s.id, label: s.name_th }))}
                      onChange={(e) => { const id = Number(e.target.value); if (id && r.skill_ids.length < 8) update(r.key, { skill_ids: [...r.skill_ids, id] }); }} />
                    {!!r.skill_ids.length && (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                        {r.skill_ids.map((id) => (
                          <button key={id} type="button" className="sc-chip" aria-label={`เอาทักษะ ${skillName.get(id)} ออก`} onClick={() => update(r.key, { skill_ids: r.skill_ids.filter((x) => x !== id) })}>{skillName.get(id)} ×</button>
                        ))}
                      </div>
                    )}
                  </Field>
                )}
                {errors[r.key] && <FieldMessage tone="error">{errors[r.key]}</FieldMessage>}
              </div>
            ))}
            {!!rows.length && (
              <div className="stack-sm">
                <Checkbox checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} label="แสดงรายการที่บันทึกในพอร์ตโฟลิโอสาธารณะ" description="ปิดไว้ก่อนได้ แล้วเปิดทีละรายการภายหลัง" />
                <div><Button icon={Save} loading={saving} disabled={saving || !kept.length} onClick={save}>{`บันทึก ${kept.length} รายการ`}</Button></div>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
