/**
 * Checks on an AI rewrite of Thai wording. A rewrite may change how a sentence
 * reads, never what it says: numbers, code, English terms, links and the answer
 * key must come back exactly as they were.
 */

/** Things that must survive a rewrite: numbers, latin words/identifiers, `code`, links. */
export function keepTokens(text: string | null | undefined): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const m of text.matchAll(/https?:\/\/\S+|`[^`]+`|[A-Za-z_][A-Za-z0-9_.()\[\]]*|\d+(?:[.,:/]\d+)*/g)) out.push(m[0].replace(/[.,)]+$/, ""));
  return out.sort();
}

/** Latin words that are just English glue may change; identifiers and numbers may not. */
const SOFT = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "is", "e", "g", "i"]);
const hard = (xs: string[]) => xs.filter((x) => !SOFT.has(x.toLowerCase()));

export function sameTokens(before: string | null | undefined, after: string | null | undefined) {
  const a = hard(keepTokens(before)), b = hard(keepTokens(after));
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export type QuestionText = {
  prompt: string;
  choices: { id: string; text: string }[];
  explanation: string;
  distractor_rationale?: Record<string, string> | null;
};

/** null when the rewrite is safe to store, otherwise why not (Thai, shown to admins). */
export function checkQuestionRewrite(before: QuestionText, after: QuestionText): string | null {
  if (after.choices.length !== before.choices.length) return "จำนวนตัวเลือกไม่เท่าเดิม";
  const ids = (q: QuestionText) => q.choices.map((c) => c.id).join(",");
  if (ids(after) !== ids(before)) return "ลำดับหรือรหัสตัวเลือกเปลี่ยน";
  if (!sameTokens(before.prompt, after.prompt)) return "โจทย์มีตัวเลข โค้ด หรือคำภาษาอังกฤษเปลี่ยนไป";
  for (let i = 0; i < before.choices.length; i++) {
    if (!sameTokens(before.choices[i].text, after.choices[i].text)) return `ตัวเลือก ${before.choices[i].id} มีตัวเลข โค้ด หรือคำภาษาอังกฤษเปลี่ยนไป`;
  }
  if (!sameTokens(before.explanation, after.explanation)) return "เฉลยมีตัวเลข โค้ด หรือคำภาษาอังกฤษเปลี่ยนไป";
  const br = before.distractor_rationale ?? {}, ar = after.distractor_rationale ?? {};
  if (Object.keys(br).sort().join() !== Object.keys(ar).sort().join()) return "เหตุผลของตัวเลือกผิดไม่ครบเหมือนเดิม";
  for (const k of Object.keys(br)) if (!sameTokens(br[k], ar[k])) return `เหตุผลของตัวเลือก ${k} มีตัวเลขหรือคำภาษาอังกฤษเปลี่ยนไป`;
  return null;
}

/** True when nothing but whitespace changed. */
export function sameText(a: string | null | undefined, b: string | null | undefined) {
  return (a ?? "").replace(/\s+/g, " ").trim() === (b ?? "").replace(/\s+/g, " ").trim();
}

export function questionUnchanged(before: QuestionText, after: QuestionText) {
  return sameText(before.prompt, after.prompt) && sameText(before.explanation, after.explanation)
    && before.choices.every((c, i) => sameText(c.text, after.choices[i]?.text))
    && Object.keys(before.distractor_rationale ?? {}).every((k) => sameText(before.distractor_rationale?.[k], after.distractor_rationale?.[k]));
}

/** null when a listing text rewrite is safe, otherwise why not. */
export function checkTextRewrite(before: string, after: string, max: number): string | null {
  if (!after.trim()) return "ข้อความใหม่ว่างเปล่า";
  if (after.length > max) return "ข้อความใหม่ยาวเกินที่บันทึกได้";
  if (after.length > before.length * 1.6 + 40) return "ข้อความใหม่ยาวกว่าเดิมมาก อาจมีการเพิ่มเนื้อหา";
  if (!sameTokens(before, after)) return "ตัวเลข วันที่ ลิงก์ หรือคำภาษาอังกฤษเปลี่ยนไป";
  return null;
}
