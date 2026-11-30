import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import { proposeScopeAi } from "./ai";
import { audit, type Admin } from "./db";
import { approveVersion, generateAndValidate } from "./generation-service";

/**
 * Automatic mode. Each call to autoStep does one small piece of work, so the
 * admin page can call it again and again and show progress:
 *   1. create default blueprints for every approved scope that has none (no AI)
 *   2. write questions for the assessment that is most short of them (1 AI batch)
 *   3. propose the content scope for one skill that has none yet (1 AI call)
 * People still approve every scope and every question before students see it.
 */
export const AUTO_LEVELS = [1, 2, 3] as const;
const BATCH = 8;
/** Keep at least this many questions per difficulty in each skill + level, so tests vary between students and retakes. */
export const BANK_TARGET_PER_DIFFICULTY = 4;
// Level test: 10 questions, 2 at each difficulty D1-D5.
const STD_DIST: Record<string, number> = { "1": 2, "2": 2, "3": 2, "4": 2, "5": 2 };
const STD_TOTAL = 10, STD_MINUTES = 15;
// Earlier defaults (20 and 50 questions); active ones are moved to the new default automatically.
const OLD_DEFAULTS: { total: number; dist: Record<string, number> }[] = [
  { total: 20, dist: { "1": 4, "2": 5, "3": 5, "4": 4, "5": 2 } },
  { total: 50, dist: { "1": 10, "2": 10, "3": 10, "4": 10, "5": 10 } },
];
const PRACTICE_DIST: Record<string, number> = { "1": 2, "2": 2, "3": 2, "4": 2, "5": 2 };

export type AutoResult = { state: "working" | "waiting_approval" | "done" | "error"; message: string; progressed: boolean };

/** True once the automatic-mode migration (proposal_status) is installed. */
export const autoReady = cache(async () => {
  const { error } = await createAdminClient().from("learning_objectives").select("proposal_status").limit(1);
  return !error;
});

/* ------------------------------- blueprints ------------------------------- */

/** Active level tests still on an earlier default get a new 10-question version (history is kept). */
async function upgradeOldDefaults(admin: Admin, actorId: string) {
  const { data } = await admin.from("assessment_blueprints").select("*").eq("is_active", true).eq("mode", "standardized").in("total_questions", OLD_DEFAULTS.map((o) => o.total));
  let n = 0;
  for (const b of data ?? []) {
    const d = b.difficulty_distribution as Record<string, number>;
    const old = OLD_DEFAULTS.find((o) => o.total === b.total_questions);
    if (!old || Object.keys(old.dist).some((k) => Number(d[k]) !== old.dist[k])) continue;
    const { data: last } = await admin.from("assessment_blueprints").select("version").eq("skill_id", b.skill_id).eq("proficiency_level", b.proficiency_level).eq("mode", "standardized").order("version", { ascending: false }).limit(1).single();
    await admin.from("assessment_blueprints").update({ is_active: false }).eq("id", b.id);
    const { error } = await admin.from("assessment_blueprints").insert({
      skill_id: b.skill_id, proficiency_level: b.proficiency_level, mode: "standardized", version: (last?.version ?? b.version) + 1,
      title: b.title, total_questions: STD_TOTAL, difficulty_distribution: STD_DIST, objective_ids: b.objective_ids, pass_pct: b.pass_pct,
      time_limit_minutes: STD_MINUTES, repeat_window_days: b.repeat_window_days, supersedes_id: b.id, created_by: actorId,
    });
    if (error) { await admin.from("assessment_blueprints").update({ is_active: true }).eq("id", b.id); continue; }
    n++;
    await audit(admin, actorId, "auto_upgrade_blueprint", "assessment_blueprint", b.id, { total_questions: STD_TOTAL });
  }
  return n;
}

export async function ensureDefaultBlueprints(admin: Admin, actorId: string) {
  await upgradeOldDefaults(admin, actorId);
  const [{ data: objs }, { data: bps }, { data: skills }] = await Promise.all([
    admin.from("learning_objectives").select("skill_id,proficiency_level").eq("is_active", true),
    admin.from("assessment_blueprints").select("skill_id,proficiency_level,mode"),
    admin.from("skills").select("id,name_th"),
  ]);
  const has = new Set((bps ?? []).map((b) => `${b.skill_id}:${b.proficiency_level}:${b.mode}`));
  const name = new Map((skills ?? []).map((s) => [s.id, s.name_th]));
  const pairs = new Set((objs ?? []).filter((o) => o.proficiency_level <= 3).map((o) => `${o.skill_id}:${o.proficiency_level}`));
  let created = 0;
  for (const p of pairs) {
    const [skillId, level] = p.split(":").map(Number);
    for (const mode of ["standardized", "practice"] as const) {
      // An admin may have switched a blueprint off on purpose: only fill gaps that never had one.
      if (has.has(`${p}:${mode}`)) continue;
      const std = mode === "standardized";
      const { error } = await admin.from("assessment_blueprints").insert({
        skill_id: skillId, proficiency_level: level, mode, version: 1,
        title: `${name.get(skillId) ?? "ทักษะ"} ระดับ ${level}: ${std ? "สอบวัดระดับ" : "ฝึกทำ"}`,
        total_questions: std ? STD_TOTAL : 10, difficulty_distribution: std ? STD_DIST : PRACTICE_DIST,
        pass_pct: 70, time_limit_minutes: std ? STD_MINUTES : null, repeat_window_days: 90, created_by: actorId,
      });
      if (!error) { created++; await audit(admin, actorId, "auto_create_blueprint", "assessment_blueprint", null, { skill_id: skillId, level, mode }); }
    }
  }
  return created;
}

/* ------------------------------- needs ------------------------------- */

type Need = { skillId: number; level: number; short: Record<number, number>; total: number; objectiveIds: number[]; perObjective: Map<number, number> };

/** For every active blueprint: how many more questions each difficulty needs (approved + waiting for approval count as supply). */
export async function questionNeeds(admin: Admin): Promise<Need[]> {
  const [{ data: bps }, { data: objs }] = await Promise.all([
    admin.from("assessment_blueprints").select("skill_id,proficiency_level,difficulty_distribution,objective_ids").eq("is_active", true),
    admin.from("learning_objectives").select("id,skill_id,proficiency_level").eq("is_active", true),
  ]);
  const want = new Map<string, { need: Record<number, number>; objectiveIds: Set<number> }>();
  for (const b of bps ?? []) {
    const key = `${b.skill_id}:${b.proficiency_level}`;
    const w = want.get(key) ?? { need: {}, objectiveIds: new Set<number>() };
    for (const [d, n] of Object.entries(b.difficulty_distribution as Record<string, number>)) w.need[Number(d)] = Math.max(w.need[Number(d)] ?? 0, Number(n));
    const ids = (b.objective_ids as number[] | null)?.length ? (b.objective_ids as number[]) : (objs ?? []).filter((o) => o.skill_id === b.skill_id && o.proficiency_level === b.proficiency_level).map((o) => o.id);
    ids.forEach((i) => w.objectiveIds.add(i));
    want.set(key, w);
  }
  const out: Need[] = [];
  for (const [key, w] of want) {
    const [skillId, level] = key.split(":").map(Number);
    const objectiveIds = [...w.objectiveIds].filter((id) => (objs ?? []).some((o) => o.id === id));
    if (!objectiveIds.length) continue;
    const { have, perObjective } = await supply(admin, skillId, level);
    const short: Record<number, number> = {};
    let total = 0;
    for (const d of [1, 2, 3, 4, 5]) w.need[d] = Math.max(w.need[d] ?? 0, BANK_TARGET_PER_DIFFICULTY);
    for (const [d, n] of Object.entries(w.need)) { const s = Math.max(0, n - (have[Number(d)] ?? 0)); if (s) { short[Number(d)] = s; total += s; } }
    out.push({ skillId, level, short, total, objectiveIds, perObjective });
  }
  return out.sort((a, b) => a.level - b.level || a.skillId - b.skillId);
}

async function supply(admin: Admin, skillId: number, level: number) {
  const { data: bank } = await admin.from("question_bank").select("id,objective_id,current_version_id").eq("skill_id", skillId).eq("proficiency_level", level).eq("is_retired", false);
  const have: Record<number, number> = {};
  const perObjective = new Map<number, number>();
  const rows = bank ?? [];
  const byQ = new Map<string, { status: string; difficulty: number; id: string; created_at: string }[]>();
  for (let i = 0; i < rows.length; i += 100) {
    const { data } = await admin.from("question_versions").select("id,question_id,status,difficulty,created_at").in("question_id", rows.slice(i, i + 100).map((r) => r.id)).in("status", ["approved", "validated", "needs_review"]);
    for (const v of data ?? []) byQ.set(v.question_id, [...(byQ.get(v.question_id) ?? []), v]);
  }
  for (const q of rows) {
    const vs = byQ.get(q.id) ?? [];
    // In use: the approved current version. New and waiting: the newest pending version.
    const v = (q.current_version_id && vs.find((x) => x.id === q.current_version_id && x.status === "approved"))
      || (!q.current_version_id && vs.sort((a, b) => b.created_at.localeCompare(a.created_at))[0]);
    if (!v) continue;
    have[v.difficulty] = (have[v.difficulty] ?? 0) + 1;
    perObjective.set(q.objective_id, (perObjective.get(q.objective_id) ?? 0) + 1);
  }
  return { have, perObjective };
}

/* ------------------------------- one step ------------------------------- */

export async function autoStep(admin: Admin, actorId: string): Promise<AutoResult> {
  const madeBlueprints = await ensureDefaultBlueprints(admin, actorId);

  // 2. Questions for the assessment that is most short (lowest level first).
  const need = (await questionNeeds(admin)).find((n) => n.total > 0);
  if (need) {
    const plan: number[] = [];
    for (const d of [1, 2, 3, 4, 5]) for (let i = 0; i < (need.short[d] ?? 0) && plan.length < BATCH; i++) plan.push(d);
    const objectiveId = [...need.objectiveIds].sort((a, b) => (need.perObjective.get(a) ?? 0) - (need.perObjective.get(b) ?? 0))[0];
    const skill = await skillName(admin, need.skillId);
    const res = await generateAndValidate(admin, actorId, { objectiveId, plan });
    if (!res.ok) return { state: "error", message: `${skill} ระดับ ${need.level}: ${res.error}`, progressed: false };
    const s = res.summary;
    return {
      state: "working",
      progressed: s.validated + s.needsReview + s.approved > 0,
      message: `${skill} ระดับ ${need.level}: สร้าง ${s.created} ข้อ (ผ่านการตรวจ ${s.validated + s.approved}, ต้องให้คนดู ${s.needsReview}, ไม่ผ่าน ${s.rejected}) ยังขาดอีก ${Math.max(0, need.total - (s.validated + s.needsReview + s.approved))} ข้อ`,
    };
  }

  // 3. Scope for one skill that has no objectives for some of levels 1-3.
  const target = await nextScopeTarget(admin);
  if (target) {
    const res = await proposeScope(admin, actorId, target.skillId, target.levels);
    if (!res.ok) return { state: "error", message: `${target.name}: ${res.error}`, progressed: false };
    return { state: "working", progressed: true, message: `${target.name}: AI เสนอขอบเขตเนื้อหา ${res.count} หัวข้อ (ระดับ ${target.levels.join(", ")}) รอคุณอนุมัติ` };
  }

  const { count } = await admin.from("learning_objectives").select("id", { count: "exact", head: true }).eq("proposal_status", "proposed");
  if (count) return { state: "waiting_approval", progressed: madeBlueprints > 0, message: `รอคุณอนุมัติขอบเขตเนื้อหาอีก ${count} หัวข้อ เมื่ออนุมัติแล้วกดเริ่มอีกครั้ง AI จะออกข้อสอบให้` };
  return { state: "done", progressed: madeBlueprints > 0, message: "ครบแล้ว ทุกแบบประเมินมีข้อสอบพอ (นับรวมข้อที่รออนุมัติ)" };
}

async function skillName(admin: Admin, id: number) {
  const { data } = await admin.from("skills").select("name_th").eq("id", id).maybeSingle();
  return data?.name_th ?? `ทักษะ ${id}`;
}

async function nextScopeTarget(admin: Admin) {
  const [{ data: skills }, { data: objs }] = await Promise.all([
    admin.from("skills").select("id,name_th").order("id"),
    admin.from("learning_objectives").select("skill_id,proficiency_level,is_active,proposal_status"),
  ]);
  for (const s of skills ?? []) {
    // A level counts as covered when it has any objective that is active, proposed, or was rejected (never ask again).
    const covered = new Set((objs ?? []).filter((o) => o.skill_id === s.id && (o.is_active || o.proposal_status === "proposed" || o.proposal_status === "rejected")).map((o) => o.proficiency_level));
    const levels = AUTO_LEVELS.filter((l) => !covered.has(l));
    if (levels.length) return { skillId: s.id, name: s.name_th, levels: [...levels] };
  }
  return null;
}

/* ------------------------------- scope ------------------------------- */

export async function proposeScope(admin: Admin, actorId: string, skillId: number, levels: number[]): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const [{ data: skill }, { data: rubric }, { data: existing }] = await Promise.all([
    admin.from("skills").select("id,code,name_th,name_en,description_th,skill_domains(name_th)").eq("id", skillId).single(),
    admin.from("rubric_versions").select("descriptors").eq("skill_id", skillId).eq("is_current", true).maybeSingle(),
    admin.from("learning_objectives").select("code,proficiency_level,subskill_name_th,description_th,version").eq("skill_id", skillId),
  ]);
  if (!skill) return { ok: false, error: "ไม่พบทักษะ" };
  const d = (rubric?.descriptors ?? {}) as Record<string, { can_do?: string }>;
  const res = await proposeScopeAi(actorId, {
    skill: { name_th: skill.name_th, name_en: skill.name_en, description_th: skill.description_th ?? "", domain_th: (skill.skill_domains as unknown as { name_th: string } | null)?.name_th ?? "" },
    levels: levels.map((l) => ({ level: l, can_do: d[String(l)]?.can_do ?? `ระดับ ${l}` })),
    existing: (existing ?? []).map((o) => ({ level: o.proficiency_level, code: o.code, subskill_name_th: o.subskill_name_th, description_th: o.description_th })),
  });
  if (!res.ok) return { ok: false, error: AI_FAILURE_TEXT[res.reason] };

  const prefix = (skill.code ?? "SK").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "SK";
  const used = new Set((existing ?? []).map((o) => o.code));
  const rows = [];
  for (const o of res.data) {
    const sub = o.subskill_code.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "topic";
    let code = `${prefix}${o.level}.${sub.toUpperCase()}`.slice(0, 38);
    for (let n = 2; used.has(code); n++) code = `${prefix}${o.level}.${sub.toUpperCase().slice(0, 26)}_${n}`;
    used.add(code);
    rows.push({
      skill_id: skillId, proficiency_level: o.level, code, version: 1,
      subskill_code: sub.length >= 2 ? sub : `${sub}_x`, subskill_name_th: o.subskill_name_th.trim(),
      description_th: o.description_th.trim(),
      allowed_topics: o.allowed_topics.map((t) => t.trim()).filter(Boolean).slice(0, 30),
      excluded_topics: o.excluded_topics.map((t) => t.trim()).filter(Boolean),
      forbidden_terms: o.forbidden_terms.map((t) => t.toLowerCase()).filter((t) => t.trim().length >= 2),
      is_active: false, proposal_status: "proposed", created_by: actorId,
    });
  }
  if (!rows.length) return { ok: false, error: AI_FAILURE_TEXT.invalid_output };
  const { error } = await admin.from("learning_objectives").insert(rows);
  if (error) return { ok: false, error: "บันทึกไม่สำเร็จ" };
  await audit(admin, actorId, "ai_propose_scope", "skill", skillId, { levels, objectives: rows.map((r) => r.code), model: res.model });
  return { ok: true, count: rows.length };
}

export async function decideScope(admin: Admin, actorId: string, skillId: number | null, approve: boolean) {
  let q = admin.from("learning_objectives").update(approve ? { proposal_status: "approved", is_active: true } : { proposal_status: "rejected" }).eq("proposal_status", "proposed");
  if (skillId != null) q = q.eq("skill_id", skillId);
  const { data, error } = await q.select("id");
  if (error) return { error: "บันทึกไม่สำเร็จ" };
  await audit(admin, actorId, approve ? "approve_ai_scope" : "reject_ai_scope", "skill", skillId, { objectives: (data ?? []).map((r) => r.id) });
  if (approve) await ensureDefaultBlueprints(admin, actorId);
  return { count: data?.length ?? 0 };
}

/** Approve every question that passed all checks (not the ones that need a person to look). */
export async function approveAllValidated(admin: Admin, actorId: string, limit = 200) {
  const { data } = await admin.from("question_versions").select("id").eq("status", "validated").order("created_at").limit(limit);
  let ok = 0;
  for (const v of data ?? []) if (!(await approveVersion(admin, actorId, v.id, "อนุมัติทั้งหมดที่ผ่านการตรวจ"))) ok++;
  return ok;
}
