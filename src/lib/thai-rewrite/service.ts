import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Admin } from "@/lib/question-bank/db";
import { approveVersion, createEditedVersion, rejectVersion } from "@/lib/question-bank/generation-service";
import type { Choice, DraftQuestion } from "@/lib/question-bank/types";
import { AI_FAILURE_TEXT, type AiFailure } from "@/lib/ai/gemini";
import { rewriteQuestions, rewriteTexts } from "./ai";
import { checkQuestionRewrite, checkTextRewrite, questionUnchanged, sameText } from "./guards";

/**
 * Rewrites the Thai wording of content that is already on the site, so it reads
 * like Thai written by a person. Nothing is overwritten without a way back:
 * - a question gets a NEW version (the old one stays and keeps its history);
 * - a competition/camp text is stored before and after in thai_rewrites, and is
 *   only written to the listing when an admin applies it (undo writes it back).
 */

type Table = "question_versions" | "competitions" | "camps" | "skills" | "rubric_versions" | "learning_objectives";
type Field = string;
export type Rewrite = {
  id: string; target_table: Table; target_id: string; field: Field; old_text: string | null; new_text: string | null;
  new_version_id: string | null; new_rubric_id: number | null; status: string; note: string | null; created_at: string;
};

type Item = { id: string; values: Record<string, string | null> };
type Source = { table: Exclude<Table, "question_versions">; kind: Record<string, string>; max: (field: string) => number; load: (admin: Admin) => Promise<Item[]> };

const RUBRIC_FIELD = /^[1-4]\.(can_do|evidence)$/;
type Descriptors = Record<string, Record<string, string>>;
function flatten(d: Descriptors) {
  const out: Record<string, string> = {};
  for (const [lvl, v] of Object.entries(d ?? {})) for (const [k, t] of Object.entries(v ?? {})) if (typeof t === "string" && RUBRIC_FIELD.test(`${lvl}.${k}`)) out[`${lvl}.${k}`] = t;
  return out;
}

/** Text that is read like a sentence. Listings first: there are few of them and students see them most. */
const SOURCES: Source[] = [
  { table: "competitions", kind: { description: "รายละเอียดการแข่งขัน", eligibility_note: "เงื่อนไขผู้สมัคร" }, max: (f) => (f === "description" ? 4000 : 1000),
    load: async (a) => ((await a.from("competitions").select("id,description,eligibility_note").order("created_at", { ascending: false })).data ?? []).map((r) => ({ id: r.id, values: { description: r.description, eligibility_note: r.eligibility_note } })) },
  { table: "camps", kind: { description: "รายละเอียดค่าย", eligibility_note: "เงื่อนไขผู้สมัคร" }, max: (f) => (f === "description" ? 4000 : 500),
    load: async (a) => ((await a.from("camps").select("id,description,eligibility_note").order("created_at", { ascending: false })).data ?? []).map((r) => ({ id: r.id, values: { description: r.description, eligibility_note: r.eligibility_note } })) },
  { table: "skills", kind: { name_th: "ชื่อทักษะ (สั้น เป็นชื่อเฉพาะ)", description_th: "คำอธิบายทักษะ" }, max: (f) => (f === "name_th" ? 120 : 1000),
    load: async (a) => ((await a.from("skills").select("id,name_th,description_th").order("id")).data ?? []).map((r) => ({ id: String(r.id), values: { name_th: r.name_th, description_th: r.description_th } })) },
  { table: "rubric_versions", kind: { can_do: "สิ่งที่ทำได้ในระดับนี้", evidence: "หลักฐานที่ใช้ยืนยันระดับนี้" }, max: () => 1000,
    load: async (a) => ((await a.from("rubric_versions").select("id,descriptors").eq("is_current", true).order("skill_id")).data ?? []).map((r) => ({ id: String(r.id), values: flatten(r.descriptors as Descriptors) })) },
  { table: "learning_objectives", kind: { subskill_name_th: "ชื่อหัวข้อย่อยของทักษะ (สั้น)" }, max: () => 120,
    load: async (a) => ((await a.from("learning_objectives").select("id,subskill_name_th").eq("is_active", true).order("id")).data ?? []).map((r) => ({ id: String(r.id), values: { subskill_name_th: r.subskill_name_th } })) },
];
const kindOf = (src: Source, field: string) => src.kind[field] ?? src.kind[field.split(".")[1]] ?? field;
const hasText = (it: Item) => Object.values(it.values).some((v) => v?.trim());
const db = (a: Admin) => a as unknown as SupabaseClient;

/** False until migration 20261205000031 has been run. */
export async function rewritesReady(admin: Admin) {
  const { error } = await db(admin).from("thai_rewrites").select("id", { head: true, count: "exact" }).limit(1);
  return !error;
}

async function done(admin: Admin, table: Table) {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await db(admin).from("thai_rewrites").select("target_id,new_version_id,new_rubric_id").eq("target_table", table).range(from, from + 999);
    // A question or rubric version made by a rewrite counts as done too, so it is never rewritten again.
    for (const r of (data ?? []) as { target_id: string; new_version_id: string | null; new_rubric_id: number | null }[]) {
      ids.add(r.target_id);
      if (r.new_version_id) ids.add(r.new_version_id);
      if (r.new_rubric_id) ids.add(String(r.new_rubric_id));
    }
    if (!data || data.length < 1000) break;
  }
  return ids;
}

async function record(admin: Admin, row: Partial<Rewrite> & { target_table: Table; target_id: string; field: Field; status: string }, actorId: string, model: string | null) {
  await db(admin).from("thai_rewrites").upsert({ ...row, created_by: actorId, model }, { onConflict: "target_table,target_id,field", ignoreDuplicates: true });
}

export const KINDS: Table[] = ["competitions", "camps", "skills", "rubric_versions", "learning_objectives", "question_versions"];

/** Items of each kind: how many exist and how many are not looked at yet. */
export async function kindProgress(admin: Admin) {
  const out: Record<string, { total: number; left: number }> = {};
  for (const src of SOURCES) {
    const seen = await done(admin, src.table);
    const items = (await src.load(admin)).filter(hasText);
    out[src.table] = { total: items.length, left: items.filter((it) => !seen.has(it.id)).length };
  }
  const qDone = await done(admin, "question_versions");
  const { data: bank } = await admin.from("question_bank").select("current_version_id").eq("is_retired", false).not("current_version_id", "is", null);
  out.question_versions = { total: bank?.length ?? 0, left: (bank ?? []).filter((b) => !qDone.has(b.current_version_id!)).length };
  return out;
}

/**
 * Look at one kind again: forget the "nothing to fix" and "failed the checks" results
 * so the next run reads those items again. Pending, applied and undone items are kept.
 */
export async function resetKind(admin: Admin, table: Table) {
  const { count } = await db(admin).from("thai_rewrites").delete({ count: "exact" }).eq("target_table", table).in("status", ["unchanged", "failed"]);
  return count ?? 0;
}

/** How much is left to look at. */
export async function remaining(admin: Admin) {
  const qDone = await done(admin, "question_versions");
  const { data: bank } = await admin.from("question_bank").select("current_version_id").eq("is_retired", false).not("current_version_id", "is", null);
  const questions = (bank ?? []).filter((b) => !qDone.has(b.current_version_id!)).length;
  const left: Record<string, number> = {};
  for (const src of SOURCES) {
    const seen = await done(admin, src.table);
    left[src.table] = (await src.load(admin)).filter((it) => hasText(it) && !seen.has(it.id)).length;
  }
  return {
    questions,
    listings: left.competitions + left.camps,
    skills: left.skills + left.rubric_versions + left.learning_objectives,
  };
}

export type RunResult = { questions: number; texts: number; changed: number; failed: number; stoppedBy: AiFailure | null; left: number };

/** Look at the next items until the time budget runs out. Safe to call again: finished items are skipped. */
export async function runRewriteBatch(admin: Admin, actorId: string, opts: { only?: Table | null; strict?: boolean; budgetMs?: number } = {}): Promise<RunResult> {
  const until = Date.now() + (opts.budgetMs ?? 80_000);
  const out: RunResult = { questions: 0, texts: 0, changed: 0, failed: 0, stoppedBy: null, left: 0 };

  for (const src of SOURCES) {
    if (out.stoppedBy || Date.now() >= until) break;
    if (opts.only && opts.only !== src.table) continue;
    const seen = await done(admin, src.table);
    const todo = (await src.load(admin)).filter((it) => !seen.has(it.id) && hasText(it));
    for (let i = 0; i < todo.length && Date.now() < until && !out.stoppedBy; i += 6) {
      const chunk = todo.slice(i, i + 6);
      const texts = chunk.flatMap((it) => Object.entries(it.values).filter(([, v]) => v?.trim()).map(([f, v]) => ({ key: `${it.id}|${f}`, kind: kindOf(src, f), text: v! })));
      const res = await rewriteTexts(actorId, texts, undefined, opts.strict);
      if (!res.ok) { out.stoppedBy = res.reason; break; }
      const byKey = new Map(res.data.items.map((x) => [x.key, x]));
      for (const it of chunk) {
        for (const [f, before] of Object.entries(it.values)) {
          if (!before?.trim()) continue;
          const x = byKey.get(`${it.id}|${f}`);
          const base = { target_table: src.table, target_id: it.id, field: f, old_text: before };
          if (!x || !x.changed || sameText(before, x.text)) { await record(admin, { ...base, status: "unchanged" }, actorId, res.model); continue; }
          const short = f === "name_th" || f === "subskill_name_th";
          const why = checkTextRewrite(before, x.text, src.max(f)) ?? (short && x.text.length > before.length * 1.3 + 10 ? "ชื่อใหม่ยาวกว่าเดิมมาก" : null);
          if (why) { out.failed++; await record(admin, { ...base, new_text: x.text, status: "failed", note: why }, actorId, res.model); continue; }
          out.changed++;
          await record(admin, { ...base, new_text: x.text, status: "pending", note: x.issues.join(" · ").slice(0, 1000) || null }, actorId, res.model);
        }
        out.texts++;
      }
    }
  }

  // Questions: the version students get now.
  if (!out.stoppedBy && Date.now() < until && (!opts.only || opts.only === "question_versions")) {
    const seen = await done(admin, "question_versions");
    const { data: bank } = await admin.from("question_bank").select("current_version_id").eq("is_retired", false).not("current_version_id", "is", null);
    const ids = (bank ?? []).map((b) => b.current_version_id!).filter((id) => !seen.has(id));
    for (let i = 0; i < ids.length && Date.now() < until && !out.stoppedBy; i += 5) {
      const { data: versions } = await admin.from("question_versions").select("id,prompt,code,choices,correct_choice,explanation,distractor_rationale,difficulty").in("id", ids.slice(i, i + 5));
      const list = versions ?? [];
      if (!list.length) continue;
      const input = list.map((v) => ({ prompt: v.prompt, code: v.code, choices: v.choices as Choice[], correct_choice: v.correct_choice, explanation: v.explanation, distractor_rationale: v.distractor_rationale as Record<string, string> | null }));
      const res = await rewriteQuestions(actorId, input, undefined, opts.strict);
      if (!res.ok) { out.stoppedBy = res.reason; break; }
      await Promise.all(list.map(async (v, idx) => {
        const before = input[idx];
        const it = res.data.find((x) => x.index === idx);
        const base = { target_table: "question_versions" as const, target_id: v.id, field: "question" as const };
        out.questions++;
        if (!it || !it.changed) { await record(admin, { ...base, status: "unchanged" }, actorId, res.model); return; }
        const after = { prompt: it.prompt, choices: it.choices, explanation: it.explanation, distractor_rationale: before.distractor_rationale ? it.distractor_rationale : null };
        if (questionUnchanged(before, after)) { await record(admin, { ...base, status: "unchanged" }, actorId, res.model); return; }
        const why = checkQuestionRewrite(before, after);
        if (why) { out.failed++; await record(admin, { ...base, status: "failed", note: why }, actorId, res.model); return; }
        const draft: DraftQuestion = { prompt: after.prompt, code: v.code, choices: after.choices, correct_choice: v.correct_choice, explanation: after.explanation, distractor_rationale: after.distractor_rationale, difficulty: v.difficulty, objective_code: "", topics_used: [] };
        const made = await createEditedVersion(admin, actorId, v.id, draft, "ai", res.model);
        if (!made.ok || made.status === "rejected") {
          out.failed++;
          await record(admin, { ...base, status: "failed", note: made.ok ? "ตัวตรวจข้อสอบไม่ผ่านเวอร์ชันที่แก้ จึงคงข้อเดิมไว้" : made.error, new_version_id: made.ok ? made.versionId : null }, actorId, res.model);
          return;
        }
        out.changed++;
        await record(admin, { ...base, status: "pending", new_version_id: made.versionId, note: it.issues.join(" · ").slice(0, 1000) || null }, actorId, res.model);
      }));
    }
  }
  const left = await remaining(admin);
  out.left = left.questions + left.listings + left.skills;
  return out;
}

export function runMessage(r: RunResult) {
  const parts = [`ตรวจข้อสอบ ${r.questions} ข้อ และข้อความอื่น ${r.texts} รายการ`, `AI เสนอแก้ ${r.changed} รายการ`];
  if (r.failed) parts.push(`${r.failed} รายการไม่ผ่านการตรวจ จึงคงข้อความเดิม`);
  if (r.stoppedBy) parts.push(`หยุดก่อนเพราะ: ${AI_FAILURE_TEXT[r.stoppedBy]}`);
  parts.push(r.left > 0 ? `เหลืออีก ${r.left} รายการ กดอีกครั้งเพื่อทำต่อ` : "ตรวจครบทุกรายการแล้ว");
  return parts.join(" · ");
}

async function getRow(admin: Admin, id: string) {
  const { data } = await db(admin).from("thai_rewrites").select("*").eq("id", id).maybeSingle();
  return data as Rewrite | null;
}

async function mark(admin: Admin, id: string, actorId: string, status: string, note?: string) {
  await db(admin).from("thai_rewrites").update({ status, decided_by: actorId, decided_at: new Date().toISOString(), ...(note ? { note } : {}) }).eq("id", id);
}

/**
 * Rubric versions are append-only: apply every pending rewrite of one rubric as a
 * single new version (same scoring), then make it the current one.
 */
async function applyRubric(admin: Admin, actorId: string, rubricId: string): Promise<string | null> {
  const { data: rows } = await db(admin).from("thai_rewrites").select("*").eq("target_table", "rubric_versions").eq("target_id", rubricId).eq("status", "pending");
  const pending = (rows ?? []) as Rewrite[];
  if (!pending.length) return "รายการนี้ไม่ได้รออนุมัติแล้ว";
  const { data: old } = await admin.from("rubric_versions").select("id,skill_id,version,descriptors,scoring,is_current").eq("id", Number(rubricId)).single();
  if (!old?.is_current) return "เกณฑ์ระดับของทักษะนี้มีเวอร์ชันใหม่แล้ว จึงไม่ได้เปลี่ยน";
  const d = structuredClone(old.descriptors as Descriptors);
  for (const r of pending) {
    const [lvl, key] = r.field.split(".");
    if (d[lvl]?.[key] === r.old_text) d[lvl][key] = r.new_text!;
  }
  const { data: versions } = await admin.from("rubric_versions").select("version").eq("skill_id", old.skill_id);
  let n = 1;
  while ((versions ?? []).some((v) => v.version === `${old.version}-th${n}`)) n++;
  const { data: made, error } = await admin.from("rubric_versions")
    .insert({ skill_id: old.skill_id, version: `${old.version}-th${n}`.slice(0, 40), descriptors: d, scoring: old.scoring, is_current: false })
    .select("id").single();
  if (error || !made) return "สร้างเกณฑ์ระดับเวอร์ชันใหม่ไม่สำเร็จ";
  await admin.from("rubric_versions").update({ is_current: false }).eq("id", old.id);
  const { error: e2 } = await admin.from("rubric_versions").update({ is_current: true }).eq("id", made.id);
  if (e2) { await admin.from("rubric_versions").update({ is_current: true }).eq("id", old.id); return "เปลี่ยนเกณฑ์ระดับไม่สำเร็จ"; }
  const now = new Date().toISOString();
  await db(admin).from("thai_rewrites").update({ status: "applied", new_rubric_id: made.id, decided_by: actorId, decided_at: now }).in("id", pending.map((r) => r.id));
  return null;
}

const COLUMN_TABLES = new Set(["competitions", "camps", "skills", "learning_objectives"]);

/** Put a pending rewrite live. Returns an error message, or null. */
export async function applyRewrite(admin: Admin, actorId: string, id: string): Promise<string | null> {
  const r = await getRow(admin, id);
  if (!r || r.status !== "pending") return "รายการนี้ไม่ได้รออนุมัติแล้ว";
  if (r.target_table === "rubric_versions") return applyRubric(admin, actorId, r.target_id);
  if (r.target_table === "question_versions") {
    if (!r.new_version_id) return "ไม่พบเวอร์ชันใหม่";
    const err = await approveVersion(admin, actorId, r.new_version_id, "ปรับสำนวนภาษาไทยด้วย AI");
    if (err) return err;
  } else if (COLUMN_TABLES.has(r.target_table)) {
    // Only replace the wording the AI read: if an admin edited it since, keep their edit.
    const { data, error } = await db(admin).from(r.target_table).update({ [r.field]: r.new_text }).eq("id", r.target_id).eq(r.field, r.old_text!).select("id");
    if (error) return "บันทึกไม่สำเร็จ";
    if (!data?.length) { await mark(admin, id, actorId, "rejected", "ข้อความถูกแก้ไปแล้วหลังจาก AI อ่าน จึงไม่ได้เปลี่ยน"); return "ข้อความนี้ถูกแก้ไปแล้วหลังจาก AI อ่าน จึงคงฉบับปัจจุบันไว้"; }
  } else return "ไม่รู้จักประเภทข้อมูลนี้";
  await mark(admin, id, actorId, "applied");
  return null;
}

export async function rejectRewrite(admin: Admin, actorId: string, id: string): Promise<string | null> {
  const r = await getRow(admin, id);
  if (!r || r.status !== "pending") return "รายการนี้ไม่ได้รออนุมัติแล้ว";
  if (r.new_version_id) await rejectVersion(admin, actorId, r.new_version_id, "ไม่ใช้ฉบับปรับสำนวนจาก AI");
  await mark(admin, id, actorId, "rejected");
  return null;
}

/** Go back to the wording before an applied rewrite. */
export async function undoRewrite(admin: Admin, actorId: string, id: string): Promise<string | null> {
  const r = await getRow(admin, id);
  if (!r || r.status !== "applied") return "ย้อนกลับได้เฉพาะรายการที่ใช้แล้ว";
  if (r.target_table === "question_versions") {
    const { data: v } = await admin.from("question_versions").select("question_id").eq("id", r.target_id).single();
    const { data: bank } = await admin.from("question_bank").select("current_version_id").eq("id", v!.question_id).single();
    if (bank?.current_version_id !== r.new_version_id) return "ข้อนี้มีเวอร์ชันใหม่กว่าแล้ว จึงย้อนกลับจากที่นี่ไม่ได้";
    // Both versions were published, so they may swap: old back to approved, AI version superseded.
    await admin.from("question_versions").update({ status: "approved" }).eq("id", r.target_id).eq("status", "superseded");
    await admin.from("question_bank").update({ current_version_id: r.target_id }).eq("id", v!.question_id);
    await admin.from("question_versions").update({ status: "superseded" }).eq("id", r.new_version_id!).eq("status", "approved");
  } else if (r.target_table === "rubric_versions") {
    // Undo the whole new version: every wording change of that rubric goes back together.
    if (!r.new_rubric_id) return "ไม่พบเกณฑ์ระดับเวอร์ชันใหม่";
    const { data: cur } = await admin.from("rubric_versions").select("id,is_current").eq("id", r.new_rubric_id).single();
    if (!cur?.is_current) return "เกณฑ์ระดับของทักษะนี้มีเวอร์ชันใหม่กว่าแล้ว จึงย้อนกลับจากที่นี่ไม่ได้";
    await admin.from("rubric_versions").update({ is_current: false }).eq("id", r.new_rubric_id);
    await admin.from("rubric_versions").update({ is_current: true }).eq("id", Number(r.target_id));
    await db(admin).from("thai_rewrites").update({ status: "undone", decided_by: actorId, decided_at: new Date().toISOString() }).eq("new_rubric_id", r.new_rubric_id).eq("status", "applied");
    return null;
  } else {
    const { data } = await db(admin).from(r.target_table).update({ [r.field]: r.old_text }).eq("id", r.target_id).eq(r.field, r.new_text!).select("id");
    if (!data?.length) return "ข้อความถูกแก้ไปแล้วหลังจากนั้น จึงย้อนกลับอัตโนมัติไม่ได้";
  }
  await mark(admin, id, actorId, "undone");
  return null;
}

/** English for rewritten text: the meaning did not change, so the English of the old wording still fits. */
export async function rewritePairs(admin: Admin, toEnglish: (s: string) => string | null): Promise<Record<string, string>> {
  const { data, error } = await db(admin).from("thai_rewrites").select("old_text,new_text").eq("status", "applied").in("target_table", ["skills", "rubric_versions", "learning_objectives"]).not("old_text", "is", null).not("new_text", "is", null).limit(5000);
  if (error) return {};
  const out: Record<string, string> = {};
  for (const r of (data ?? []) as { old_text: string; new_text: string }[]) {
    const en = toEnglish(r.old_text);
    if (en) out[r.new_text] = en;
  }
  return out;
}

/** Apply every pending rewrite. */
export async function applyAllPending(admin: Admin, actorId: string) {
  const { data } = await db(admin).from("thai_rewrites").select("id").eq("status", "pending").order("created_at").limit(500);
  let ok = 0, failed = 0;
  for (const r of (data ?? []) as { id: string }[]) {
    const cur = await getRow(admin, r.id);
    if (cur?.status !== "pending") { if (cur?.status === "applied") ok++; continue; }
    if (await applyRewrite(admin, actorId, r.id)) failed++;
    else ok++;
  }
  return { ok, failed };
}

/** Rows for the admin page, with the before/after text of questions filled in. */
export async function listRewrites(admin: Admin, status: string, table: string | null, page = 0, limit = 50) {
  let q = db(admin).from("thai_rewrites").select("*", { count: "exact" }).eq("status", status);
  if (table) q = q.eq("target_table", table);
  const { data, count } = await q.order("created_at", { ascending: false }).range(page * limit, page * limit + limit - 1);
  const rows = (data ?? []) as Rewrite[];
  const vids = rows.flatMap((r) => r.target_table === "question_versions" ? [r.target_id, ...(r.new_version_id ? [r.new_version_id] : [])] : []);
  const { data: versions } = vids.length ? await admin.from("question_versions").select("id,prompt,code,choices,correct_choice,explanation").in("id", vids) : { data: [] };
  const vmap = new Map((versions ?? []).map((v) => [v.id, v]));
  const names = new Map<string, string>();
  for (const t of ["competitions", "camps"] as const) {
    const ids = rows.filter((r) => r.target_table === t).map((r) => r.target_id);
    if (!ids.length) continue;
    const { data: ls } = await admin.from(t).select("id,title").in("id", ids);
    for (const l of ls ?? []) names.set(`${t}:${l.id}`, l.title);
  }
  const { data: skills } = await admin.from("skills").select("id,name_th");
  const skillName = new Map((skills ?? []).map((k) => [k.id, k.name_th]));
  for (const r of rows.filter((x) => x.target_table === "skills")) names.set(`skills:${r.target_id}`, skillName.get(Number(r.target_id)) ?? "");
  const rubricIds = rows.filter((r) => r.target_table === "rubric_versions").map((r) => Number(r.target_id));
  if (rubricIds.length) {
    const { data: rv } = await admin.from("rubric_versions").select("id,skill_id").in("id", rubricIds);
    for (const v of rv ?? []) names.set(`rubric_versions:${v.id}`, skillName.get(v.skill_id) ?? "");
  }
  const objIds = rows.filter((r) => r.target_table === "learning_objectives").map((r) => Number(r.target_id));
  if (objIds.length) {
    const { data: ob } = await admin.from("learning_objectives").select("id,skill_id,code").in("id", objIds);
    for (const o of ob ?? []) names.set(`learning_objectives:${o.id}`, `${skillName.get(o.skill_id) ?? ""} · ${o.code}`);
  }
  return {
    count: count ?? rows.length,
    rows: rows.map((r) => ({ ...r, title: names.get(`${r.target_table}:${r.target_id}`) ?? null, before: vmap.get(r.target_id) ?? null, after: r.new_version_id ? vmap.get(r.new_version_id) ?? null : null })),
  };
}

/** Rows of one status per kind of content, so every kind can be found (not only the newest 50). */
export async function tableCounts(admin: Admin, status: string) {
  const out: Record<string, number> = {};
  await Promise.all(["competitions", "camps", "skills", "rubric_versions", "learning_objectives", "question_versions"].map(async (t) => {
    const { count } = await db(admin).from("thai_rewrites").select("id", { head: true, count: "exact" }).eq("status", status).eq("target_table", t);
    out[t] = count ?? 0;
  }));
  return out;
}

export async function statusCounts(admin: Admin) {
  const out: Record<string, number> = {};
  await Promise.all(["pending", "applied", "unchanged", "failed", "rejected", "undone"].map(async (s) => {
    const { count } = await db(admin).from("thai_rewrites").select("id", { head: true, count: "exact" }).eq("status", s);
    out[s] = count ?? 0;
  }));
  return out;
}
