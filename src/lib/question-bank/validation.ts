/**
 * Deterministic question validation. Everything here is pure code: no AI.
 * The AI review (semantic stages) is merged in by combineValidation().
 */
import { createHash } from "node:crypto";
import type { DraftQuestion, Objective, StageResult, ValidationStage } from "./types";

const CHOICE_IDS = ["a", "b", "c", "d", "e"];

export function normalizeText(s: string) {
  return s.toLowerCase().normalize("NFKC").replace(/[\s​]+/g, " ").replace(/[“”"'`]/g, "").trim();
}

/** Hash of the question content: same prompt + code + choice set = same question. */
export function contentHash(q: Pick<DraftQuestion, "prompt" | "code" | "choices">) {
  const choices = q.choices.map((c) => normalizeText(c.text)).sort().join("|");
  return createHash("sha256").update(`${normalizeText(q.prompt)}\n${normalizeText(q.code ?? "")}\n${choices}`).digest("hex").slice(0, 40);
}

/** Character 3-gram Jaccard similarity (works for Thai, which has no spaces). */
export function trigramSimilarity(a: string, b: string) {
  const grams = (s: string) => {
    const t = ` ${normalizeText(s)} `;
    const set = new Set<string>();
    for (let i = 0; i < t.length - 2; i++) set.add(t.slice(i, i + 3));
    return set;
  };
  const A = grams(a), B = grams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Phrases that usually make a single-answer question ambiguous. */
const AMBIGUITY_PATTERNS: { re: RegExp; why: string }[] = [
  { re: /ถูกทุกข้อ|ผิดทุกข้อ|all of the above|none of the above/i, why: "มีตัวเลือก \"ถูกทุกข้อ/ผิดทุกข้อ\"" },
  { re: /ข้อใดไม่ถูกต้องที่สุด|ข้อใดถูกต้องน้อยที่สุด/, why: "ถามแบบปฏิเสธซ้อน" },
  { re: /\b(always|never)\b/i, why: "ใช้คำเด็ดขาด always/never" },
  { re: /เสมอ|ไม่เคย/, why: "ใช้คำเด็ดขาด เสมอ/ไม่เคย" },
];

export type DeterministicContext = {
  objective: Objective;
  requested: { skill_id: number; proficiency_level: number; difficulty: number };
  /** prompts already in the bank for this skill (for duplicate detection) */
  existing: { id: string; prompt: string; hash: string }[];
  /** other questions in the same generated batch */
  batch: DraftQuestion[];
};

/**
 * Stages that code can decide on its own. Severity "reject" means the question
 * can never be published; "review" means a human must look.
 */
export function deterministicChecks(q: DraftQuestion, ctx: DeterministicContext): StageResult[] {
  const out: StageResult[] = [];
  const push = (stage: ValidationStage, ok: boolean, detail: string, failSeverity: "reject" | "review" = "reject") =>
    out.push({ stage, ok, severity: ok ? "pass" : failSeverity, detail });

  // 1. structure
  const ids = q.choices.map((c) => c.id);
  const problems: string[] = [];
  if (q.choices.length < 3 || q.choices.length > 5) problems.push("ต้องมี 3-5 ตัวเลือก");
  if (ids.some((id, i) => id !== CHOICE_IDS[i])) problems.push("รหัสตัวเลือกต้องเรียง a, b, c, ...");
  if (!ids.includes(q.correct_choice)) problems.push("เฉลยไม่อยู่ในตัวเลือก");
  const texts = q.choices.map((c) => normalizeText(c.text));
  if (new Set(texts).size !== texts.length) problems.push("มีตัวเลือกซ้ำกัน");
  if (texts.some((t) => !t)) problems.push("มีตัวเลือกว่าง");
  if (q.prompt.trim().length < 10) problems.push("โจทย์สั้นเกินไป");
  if (q.explanation.trim().length < 20) problems.push("คำอธิบายเฉลยสั้นเกินไป");
  push("structure", !problems.length, problems.length ? problems.join(", ") : "โครงสร้างถูกต้อง");

  // 2. objective alignment (deterministic part: the generator claimed the requested objective)
  const objOk = q.objective_code === ctx.objective.code;
  push("objective_alignment", objOk, objOk ? `อ้างจุดประสงค์ ${ctx.objective.code}` : `อ้างจุดประสงค์ ${q.objective_code} ไม่ใช่ ${ctx.objective.code}`);

  // 3. content scope: forbidden terms and excluded topics must not appear
  const haystack = `${q.prompt}\n${q.code ?? ""}\n${q.choices.map((c) => c.text).join("\n")}`.toLowerCase();
  const hitTerms = ctx.objective.forbidden_terms.filter((t) => t.trim() && haystack.includes(t.toLowerCase()));
  const hitTopics = ctx.objective.excluded_topics.filter((t) => t.trim().length >= 3 && haystack.includes(t.toLowerCase()));
  const topicClaims = q.topics_used.filter((t) => !ctx.objective.allowed_topics.some((a) => normalizeText(a).includes(normalizeText(t)) || normalizeText(t).includes(normalizeText(a))));
  const scopeOk = !hitTerms.length && !hitTopics.length;
  push("content_scope", scopeOk,
    scopeOk
      ? (topicClaims.length ? `ไม่พบคำนอกขอบเขต (หัวข้อที่ AI ระบุแต่ไม่ตรงรายการ: ${topicClaims.join(", ")})` : "ไม่พบคำหรือหัวข้อนอกขอบเขต")
      : `พบเนื้อหานอกขอบเขต: ${[...hitTerms.map((t) => `"${t.trim()}"`), ...hitTopics].join(", ")}`);

  // 4. difficulty: must be the requested one and in range
  const dOk = Number.isInteger(q.difficulty) && q.difficulty >= 1 && q.difficulty <= 5 && q.difficulty === ctx.requested.difficulty;
  push("difficulty", dOk, dOk ? `D${q.difficulty}` : `ระดับความยาก D${q.difficulty} ไม่ตรงกับที่ขอ D${ctx.requested.difficulty}`, "review");

  // 5. ambiguity (heuristics; the AI reviewer checks meaning)
  const amb = AMBIGUITY_PATTERNS.filter((p) => p.re.test(haystack)).map((p) => p.why);
  push("ambiguity", !amb.length, amb.length ? `อาจกำกวม: ${amb.join(", ")}` : "ไม่พบรูปแบบที่กำกวม", "review");

  // 6. duplicates: exact hash, near-duplicate text in the bank or in this batch
  const hash = contentHash(q);
  const exact = ctx.existing.find((e) => e.hash === hash);
  let near: { prompt: string; sim: number } | null = null;
  for (const e of ctx.existing) {
    const sim = trigramSimilarity(q.prompt + (q.code ?? ""), e.prompt);
    if (sim >= 0.8 && (!near || sim > near.sim)) near = { prompt: e.prompt, sim };
  }
  for (const other of ctx.batch) {
    if (other === q) break; // only compare with earlier questions in the batch
    const sim = trigramSimilarity(q.prompt + (q.code ?? ""), other.prompt + (other.code ?? ""));
    if (sim >= 0.8 && (!near || sim > near.sim)) near = { prompt: other.prompt, sim };
  }
  if (exact) push("duplicate", false, "ซ้ำกับข้อที่มีอยู่แล้วทุกตัวอักษร");
  else if (near) push("duplicate", false, `คล้ายข้อเดิม ${Math.round(near.sim * 100)}%: "${near.prompt.slice(0, 80)}"`);
  else push("duplicate", true, "ไม่ซ้ำกับข้อเดิม");

  return out;
}

export type AiReview = {
  skill_aligned: boolean;
  objective_aligned: boolean;
  in_scope: boolean;
  out_of_scope_concepts: string[];
  level_appropriate: boolean;
  estimated_difficulty: number;
  /** the reviewer's own answer, solved WITHOUT seeing the key */
  solved_choice: string;
  ambiguous: boolean;
  issues: string[];
  /** false when the Thai reads unnaturally (sent to a person, never rejected) */
  language_ok?: boolean;
  language_issues?: string[];
};

/** Merge deterministic results with the AI reviewer's judgement into all 8 stages. */
export function combineValidation(det: StageResult[], q: DraftQuestion, ai: AiReview | null): { stages: StageResult[]; status: "validated" | "needs_review" | "rejected" } {
  const stages = [...det];
  const set = (stage: ValidationStage, ok: boolean, detail: string, failSeverity: "reject" | "review") => {
    const prev = stages.find((s) => s.stage === stage);
    if (prev) {
      // AI can only make a stage stricter, never overturn a deterministic failure.
      if (!ok) { prev.ok = false; prev.severity = prev.severity === "reject" ? "reject" : failSeverity; prev.detail = `${prev.detail}; AI: ${detail}`; }
      else prev.detail = `${prev.detail}; AI: ${detail}`;
    } else stages.push({ stage, ok, severity: ok ? "pass" : failSeverity, detail });
  };
  if (!ai) {
    // Without the semantic review a human has to look at every question.
    for (const s of ["skill_alignment", "proficiency_level", "answer_correctness"] as ValidationStage[]) {
      stages.push({ stage: s, ok: false, severity: "review", detail: "ยังไม่ได้ตรวจโดย AI ต้องให้คนตรวจ" });
    }
  } else {
    set("skill_alignment", ai.skill_aligned, ai.skill_aligned ? "ตรงกับทักษะ" : "ไม่ตรงกับทักษะ", "reject");
    set("objective_alignment", ai.objective_aligned, ai.objective_aligned ? "ตรงกับจุดประสงค์" : "ไม่ตรงกับจุดประสงค์", "reject");
    set("content_scope", ai.in_scope, ai.in_scope ? "อยู่ในขอบเขต" : `นอกขอบเขต: ${ai.out_of_scope_concepts.join(", ") || "ไม่ระบุ"}`, "reject");
    set("proficiency_level", ai.level_appropriate, ai.level_appropriate ? "เหมาะกับระดับ" : "ไม่เหมาะกับระดับที่กำหนด", "reject");
    const dGap = Math.abs(ai.estimated_difficulty - q.difficulty);
    set("difficulty", dGap <= 1, `AI ประเมินว่า D${ai.estimated_difficulty}`, "review");
    const keyOk = ai.solved_choice === q.correct_choice;
    set("answer_correctness", keyOk, keyOk ? "AI แก้โจทย์เองได้คำตอบตรงกับเฉลย" : `AI แก้โจทย์เองได้ ${ai.solved_choice} แต่เฉลยคือ ${q.correct_choice}`, "reject");
    set("ambiguity", !ai.ambiguous, ai.ambiguous ? `กำกวม: ${ai.issues.join(", ") || "ไม่ระบุ"}` : "ไม่กำกวม", "review");
    if (ai.language_ok !== undefined) {
      set("language", ai.language_ok, ai.language_ok ? "ภาษาไทยอ่านลื่น" : `ภาษาไทยควรปรับ: ${ai.language_issues?.join(", ") || "ไม่ระบุ"}`, "review");
    }
  }
  const order: ValidationStage[] = ["structure", "skill_alignment", "objective_alignment", "content_scope", "proficiency_level", "difficulty", "answer_correctness", "ambiguity", "language", "duplicate"];
  stages.sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage));
  const status = stages.some((s) => s.severity === "reject") ? "rejected" : stages.some((s) => s.severity === "review") ? "needs_review" : "validated";
  return { stages, status };
}
