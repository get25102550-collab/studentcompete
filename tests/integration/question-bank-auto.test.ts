/**
 * Automatic mode against a running local Supabase: AI-proposed scopes stay
 * inactive until approved, approval creates default blueprints, needs are
 * counted per difficulty, and "approve all" publishes only fully checked questions.
 * The AI calls themselves are not made here (no key); proposals are inserted as the AI step would.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import type { Database } from "@/lib/database.types";
import { approveAllValidated, decideScope, questionNeeds } from "@/lib/question-bank/auto-service";
import { storeVersion } from "@/lib/question-bank/generation-service";
import type { DraftQuestion, Objective } from "@/lib/question-bank/types";

const E: Record<string, string> = { ...process.env } as Record<string, string>;
try { for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !E[m[1]]) E[m[1]] = m[2]; } } catch { /* env only */ }
const run = !!(E.NEXT_PUBLIC_SUPABASE_URL && E.SUPABASE_SECRET_KEY);
delete process.env.GEMINI_API_KEY;
const admin = run ? createClient<Database>(E.NEXT_PUBLIC_SUPABASE_URL, E.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }) : (null as unknown as SupabaseClient<Database>);
const stamp = Date.now();
const SKILL = 25000 + (stamp % 5000);
let actor = "";

const draft = (n: number, difficulty: number, code: string): DraftQuestion => ({
  prompt: `ข้อทดสอบอัตโนมัติ ${n} ${stamp} ค่าของ x คือเท่าไร`, code: null,
  choices: [{ id: "a", text: `${n}` }, { id: "b", text: `${n + 1}` }, { id: "c", text: `${n + 2}` }, { id: "d", text: "ไม่มีค่า" }],
  correct_choice: "a", explanation: "กำหนดค่า x ไว้เท่ากับตัวเลขนี้ จึงตอบข้อ a", distractor_rationale: {}, difficulty, objective_code: code, topics_used: ["ตัวแปร"],
});

describe.skipIf(!run)("question bank automatic mode", () => {
  beforeAll(async () => {
    const { data } = await admin.auth.admin.createUser({ email: `qb-auto-${stamp}@example.test`, password: "Test-pass-1234", email_confirm: true });
    actor = data.user!.id;
    await admin.from("skills").insert({ id: SKILL, domain_id: 1, code: `qbauto_${stamp}`, name_th: `อัตโนมัติ ${stamp}`, name_en: `Auto ${stamp}` });
    const { error } = await admin.from("learning_objectives").insert(["A", "B"].map((k) => ({
      skill_id: SKILL, subskill_code: `sub_${k.toLowerCase()}`, subskill_name_th: `หัวข้อ ${k}`, code: `AU1.${k}`, proficiency_level: 1,
      description_th: `จุดประสงค์ ${k}`, allowed_topics: ["ตัวแปร"], is_active: false, proposal_status: "proposed", created_by: actor,
    })));
    expect(error).toBeNull();
  });
  afterAll(async () => { if (actor) await admin.auth.admin.deleteUser(actor); });

  it("keeps proposals out of use until approved", async () => {
    expect((await questionNeeds(admin)).find((n) => n.skillId === SKILL)).toBeUndefined();
    const { data: bps } = await admin.from("assessment_blueprints").select("id").eq("skill_id", SKILL);
    expect(bps).toHaveLength(0);
  });

  it("approving a scope activates it and creates default blueprints", async () => {
    const res = await decideScope(admin, actor, SKILL, true);
    expect(res).toEqual({ count: 2 });
    const { data: objs } = await admin.from("learning_objectives").select("is_active,proposal_status").eq("skill_id", SKILL);
    expect(objs!.every((o) => o.is_active && o.proposal_status === "approved")).toBe(true);
    const { data: bps } = await admin.from("assessment_blueprints").select("mode,total_questions,is_active").eq("skill_id", SKILL).order("mode");
    expect(bps).toEqual([{ mode: "practice", total_questions: 10, is_active: true }, { mode: "standardized", total_questions: 20, is_active: true }]);
    const need = (await questionNeeds(admin)).find((n) => n.skillId === SKILL)!;
    // Target: 10 per difficulty in the bank (more than the 4/5/5/4/2 a test uses).
    expect(need.short).toEqual({ 1: 10, 2: 10, 3: 10, 4: 10, 5: 10 });
    expect(need.total).toBe(50);
  });

  it("counts waiting questions as supply and approve-all publishes only fully checked ones", async () => {
    const { data: o } = await admin.from("learning_objectives").select("*").eq("skill_id", SKILL).eq("code", "AU1.A").single();
    const objective = o as unknown as Objective;
    const base = { objective, stages: [], model: null, reviewModel: null, embedding: null };
    await storeVersion(admin, actor, { ...base, draft: draft(1, 1, "AU1.A"), status: "validated" });
    await storeVersion(admin, actor, { ...base, draft: draft(2, 1, "AU1.A"), status: "needs_review" });
    await storeVersion(admin, actor, { ...base, draft: draft(3, 1, "AU1.A"), status: "rejected" });
    const need = (await questionNeeds(admin)).find((n) => n.skillId === SKILL)!;
    expect(need.short[1]).toBe(8);
    expect(need.perObjective.get(objective.id)).toBe(2);

    await approveAllValidated(admin, actor);
    const { data: bank } = await admin.from("question_bank").select("id,current_version_id").eq("skill_id", SKILL);
    const { data: vs } = await admin.from("question_versions").select("status").in("question_id", bank!.map((b) => b.id));
    expect(vs!.map((v) => v.status).sort()).toEqual(["approved", "needs_review", "rejected"]);
    expect((await questionNeeds(admin)).find((n) => n.skillId === SKILL)!.short[1]).toBe(8);
  });

  it("a rejected proposal is never used", async () => {
    await admin.from("learning_objectives").insert({ skill_id: SKILL, subskill_code: "sub_z", subskill_name_th: "หัวข้อ Z", code: "AU2.Z", proficiency_level: 2, description_th: "จุดประสงค์ Z", allowed_topics: ["x"], is_active: false, proposal_status: "proposed", created_by: actor });
    await decideScope(admin, actor, SKILL, false);
    const { data } = await admin.from("learning_objectives").select("is_active,proposal_status").eq("skill_id", SKILL).eq("code", "AU2.Z").single();
    expect(data).toEqual({ is_active: false, proposal_status: "rejected" });
    const { data: bps } = await admin.from("assessment_blueprints").select("id").eq("skill_id", SKILL).eq("proficiency_level", 2);
    expect(bps).toHaveLength(0);
  });
});
