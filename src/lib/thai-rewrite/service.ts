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

type Table = "question_versions" | "competitions" | "camps";
type Field = "question" | "description" | "eligibility_note";
export type Rewrite = {
  id: string; target_table: Table; target_id: string; field: Field; old_text: string | null; new_text: string | null;
  new_version_id: string | null; status: string; note: string | null; created_at: string;
};

const LIMITS: Record<string, number> = { "camps.description": 4000, "camps.eligibility_note": 500, "competitions.description": 4000, "competitions.eligibility_note": 1000 };
const db = (a: Admin) => a as unknown as SupabaseClient;

/** False until migration 20261205000031 has been run. */
export async function rewritesReady(admin: Admin) {
  const { error } = await db(admin).from("thai_rewrites").select("id", { head: true, count: "exact" }).limit(1);
  return !error;
}

async function done(admin: Admin, table: Table) {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await db(admin).from("thai_rewrites").select("target_id,new_version_id").eq("target_table", table).range(from, from + 999);
    // A question version made by a rewrite counts as done too, so it is never rewritten again.
    for (const r of (data ?? []) as { target_id: string; new_version_id: string | null }[]) { ids.add(r.target_id); if (r.new_version_id) ids.add(r.new_version_id); }
    if (!data || data.length < 1000) break;
  }
  return ids;
}

async function record(admin: Admin, row: Partial<Rewrite> & { target_table: Table; target_id: string; field: Field; status: string }, actorId: string, model: string | null) {
  await db(admin).from("thai_rewrites").upsert({ ...row, created_by: actorId, model }, { onConflict: "target_table,target_id,field", ignoreDuplicates: true });
}

/** How much is left to look at. */
export async function remaining(admin: Admin) {
  const [qDone, cDone, kDone] = await Promise.all([done(admin, "question_versions"), done(admin, "competitions"), done(admin, "camps")]);
  const { data: bank } = await admin.from("question_bank").select("current_version_id").eq("is_retired", false).not("current_version_id", "is", null);
  const questions = (bank ?? []).filter((b) => !qDone.has(b.current_version_id!)).length;
  const { data: comps } = await admin.from("competitions").select("id,description,eligibility_note");
  const { data: camps } = await admin.from("camps").select("id,description,eligibility_note");
  const has = (r: { description: string | null; eligibility_note: string | null }) => !!(r.description?.trim() || r.eligibility_note?.trim());
  return {
    questions,
    competitions: (comps ?? []).filter((c) => has(c) && !cDone.has(c.id)).length,
    camps: (camps ?? []).filter((c) => has(c) && !kDone.has(c.id)).length,
  };
}

export type RunResult = { questions: number; texts: number; changed: number; failed: number; stoppedBy: AiFailure | null; left: number };

/** Look at the next items until the time budget runs out. Safe to call again: finished items are skipped. */
export async function runRewriteBatch(admin: Admin, actorId: string, budgetMs = 80_000): Promise<RunResult> {
  const until = Date.now() + budgetMs;
  const out: RunResult = { questions: 0, texts: 0, changed: 0, failed: 0, stoppedBy: null, left: 0 };

  // Listings first: there are few of them and students see them most.
  for (const table of ["competitions", "camps"] as const) {
    const seen = await done(admin, table);
    const { data } = await admin.from(table).select("id,description,eligibility_note").order("created_at", { ascending: false });
    const todo = (data ?? []).filter((r) => !seen.has(r.id) && (r.description?.trim() || r.eligibility_note?.trim()));
    for (let i = 0; i < todo.length && Date.now() < until && !out.stoppedBy; i += 6) {
      const chunk = todo.slice(i, i + 6);
      const texts = chunk.flatMap((r) => (["description", "eligibility_note"] as const).filter((f) => r[f]?.trim()).map((f) => ({ key: `${r.id}:${f}`, kind: f === "description" ? "รายละเอียด" : "เงื่อนไขผู้สมัคร", text: r[f]! })));
      const res = await rewriteTexts(actorId, texts);
      if (!res.ok) { out.stoppedBy = res.reason; break; }
      const byKey = new Map(res.data.items.map((it) => [it.key, it]));
      for (const r of chunk) {
        for (const f of ["description", "eligibility_note"] as const) {
          const before = r[f];
          if (!before?.trim()) continue;
          const it = byKey.get(`${r.id}:${f}`);
          const base = { target_table: table, target_id: r.id, field: f, old_text: before };
          if (!it || !it.changed || sameText(before, it.text)) { await record(admin, { ...base, status: "unchanged" }, actorId, res.model); continue; }
          const why = checkTextRewrite(before, it.text, LIMITS[`${table}.${f}`]);
          if (why) { out.failed++; await record(admin, { ...base, new_text: it.text, status: "failed", note: why }, actorId, res.model); continue; }
          out.changed++;
          await record(admin, { ...base, new_text: it.text, status: "pending", note: it.issues.join(" · ").slice(0, 1000) || null }, actorId, res.model);
        }
        out.texts++;
      }
    }
  }

  // Questions: the version students get now.
  if (!out.stoppedBy && Date.now() < until) {
    const seen = await done(admin, "question_versions");
    const { data: bank } = await admin.from("question_bank").select("current_version_id").eq("is_retired", false).not("current_version_id", "is", null);
    const ids = (bank ?? []).map((b) => b.current_version_id!).filter((id) => !seen.has(id));
    for (let i = 0; i < ids.length && Date.now() < until && !out.stoppedBy; i += 5) {
      const { data: versions } = await admin.from("question_versions").select("id,prompt,code,choices,correct_choice,explanation,distractor_rationale,difficulty").in("id", ids.slice(i, i + 5));
      const list = versions ?? [];
      if (!list.length) continue;
      const input = list.map((v) => ({ prompt: v.prompt, code: v.code, choices: v.choices as Choice[], correct_choice: v.correct_choice, explanation: v.explanation, distractor_rationale: v.distractor_rationale as Record<string, string> | null }));
      const res = await rewriteQuestions(actorId, input);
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
  out.left = left.questions + left.competitions + left.camps;
  return out;
}

export function runMessage(r: RunResult) {
  const parts = [`ตรวจข้อสอบ ${r.questions} ข้อ และข้อความการแข่งขัน/ค่าย ${r.texts} รายการ`, `AI เสนอแก้ ${r.changed} รายการ`];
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

/** Put a pending rewrite live. Returns an error message, or null. */
export async function applyRewrite(admin: Admin, actorId: string, id: string): Promise<string | null> {
  const r = await getRow(admin, id);
  if (!r || r.status !== "pending") return "รายการนี้ไม่ได้รออนุมัติแล้ว";
  if (r.target_table === "question_versions") {
    if (!r.new_version_id) return "ไม่พบเวอร์ชันใหม่";
    const err = await approveVersion(admin, actorId, r.new_version_id, "ปรับสำนวนภาษาไทยด้วย AI");
    if (err) return err;
  } else {
    const table = r.target_table, field = r.field as "description" | "eligibility_note";
    // Only replace the wording the AI read: if an admin edited it since, keep their edit.
    const { data, error } = await db(admin).from(table).update({ [field]: r.new_text }).eq("id", r.target_id).eq(field, r.old_text!).select("id");
    if (error) return "บันทึกไม่สำเร็จ";
    if (!data?.length) { await mark(admin, id, actorId, "rejected", "ข้อความถูกแก้ไปแล้วหลังจาก AI อ่าน จึงไม่ได้เปลี่ยน"); return "ข้อความนี้ถูกแก้ไปแล้วหลังจาก AI อ่าน จึงคงฉบับปัจจุบันไว้"; }
  }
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
  } else {
    const field = r.field as "description" | "eligibility_note";
    const { data } = await db(admin).from(r.target_table).update({ [field]: r.old_text }).eq("id", r.target_id).eq(field, r.new_text!).select("id");
    if (!data?.length) return "ข้อความถูกแก้ไปแล้วหลังจากนั้น จึงย้อนกลับอัตโนมัติไม่ได้";
  }
  await mark(admin, id, actorId, "undone");
  return null;
}

/** Apply every pending rewrite. */
export async function applyAllPending(admin: Admin, actorId: string) {
  const { data } = await db(admin).from("thai_rewrites").select("id").eq("status", "pending").order("created_at").limit(500);
  let ok = 0, failed = 0;
  for (const r of (data ?? []) as { id: string }[]) {
    if (await applyRewrite(admin, actorId, r.id)) failed++;
    else ok++;
  }
  return { ok, failed };
}

/** Rows for the admin page, with the before/after text of questions filled in. */
export async function listRewrites(admin: Admin, status: string, limit = 50) {
  const { data, count } = await db(admin).from("thai_rewrites").select("*", { count: "exact" }).eq("status", status).order("created_at", { ascending: false }).limit(limit);
  const rows = (data ?? []) as Rewrite[];
  const vids = rows.flatMap((r) => r.target_table === "question_versions" ? [r.target_id, ...(r.new_version_id ? [r.new_version_id] : [])] : []);
  const { data: versions } = vids.length ? await admin.from("question_versions").select("id,prompt,code,choices,correct_choice,explanation").in("id", vids) : { data: [] };
  const vmap = new Map((versions ?? []).map((v) => [v.id, v]));
  const names = new Map<string, string>();
  for (const t of ["competitions", "camps"] as const) {
    const ids = rows.filter((r) => r.target_table === t).map((r) => r.target_id);
    if (!ids.length) continue;
    const { data: ls } = await admin.from(t).select("id,title").in("id", ids);
    for (const l of ls ?? []) names.set(l.id, l.title);
  }
  return {
    count: count ?? rows.length,
    rows: rows.map((r) => ({ ...r, title: names.get(r.target_id) ?? null, before: vmap.get(r.target_id) ?? null, after: r.new_version_id ? vmap.get(r.new_version_id) ?? null : null })),
  };
}

export async function statusCounts(admin: Admin) {
  const out: Record<string, number> = {};
  await Promise.all(["pending", "applied", "unchanged", "failed", "rejected", "undone"].map(async (s) => {
    const { count } = await db(admin).from("thai_rewrites").select("id", { head: true, count: "exact" }).eq("status", s);
    out[s] = count ?? 0;
  }));
  return out;
}
