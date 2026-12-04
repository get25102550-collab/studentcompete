import { describe, expect, it } from "vitest";
import { checkQuestionRewrite, checkTextRewrite, keepTokens, questionUnchanged, sameTokens } from "@/lib/thai-rewrite/guards";

const q = {
  prompt: "ทำการพิจารณาโค้ด `x = 3` แล้ว print(x) จะได้ค่าใด",
  choices: [{ id: "a", text: "3" }, { id: "b", text: "x" }, { id: "c", text: "เกิด Error" }],
  explanation: "มีความถูกต้องเพราะ x มีค่า 3",
  distractor_rationale: { b: "print แสดงค่า ไม่ใช่ชื่อ", c: "ไม่มี Error" },
};

describe("Thai rewrite guards", () => {
  it("keeps numbers, code and English words", () => {
    expect(keepTokens("รับ 30 ทีม ที่ https://a.co/x ภายใน 15/1/2569 ใช้ Python")).toEqual(["15/1/2569", "30", "Python", "https://a.co/x"].sort());
    expect(sameTokens("ภายใน 15 ม.ค.", "ไม่เกิน 15 ม.ค.")).toBe(true);
    expect(sameTokens("ภายใน 15 ม.ค.", "ภายใน 16 ม.ค.")).toBe(false);
  });
  it("accepts a wording-only question rewrite", () => {
    const after = { ...q, prompt: "ดูโค้ด `x = 3` แล้ว print(x) จะได้ค่าใด", explanation: "ถูกต้อง เพราะ x มีค่า 3" };
    expect(checkQuestionRewrite(q, after)).toBeNull();
    expect(questionUnchanged(q, after)).toBe(false);
    expect(questionUnchanged(q, { ...q })).toBe(true);
  });
  it("rejects changed answers, code or choice order", () => {
    expect(checkQuestionRewrite(q, { ...q, choices: [q.choices[1], q.choices[0], q.choices[2]] })).not.toBeNull();
    expect(checkQuestionRewrite(q, { ...q, prompt: "ดูโค้ด `x = 4` แล้ว print(x) จะได้ค่าใด" })).not.toBeNull();
    expect(checkQuestionRewrite(q, { ...q, choices: [{ id: "a", text: "4" }, q.choices[1], q.choices[2]] })).not.toBeNull();
    expect(checkQuestionRewrite(q, { ...q, distractor_rationale: { b: "x" } })).not.toBeNull();
  });
  it("checks listing text", () => {
    const before = "ทำการรับสมัครทีมละ 3 คน ถึง 30 ม.ค. 2569 สมัครที่ https://x.org";
    expect(checkTextRewrite(before, "รับสมัครทีมละ 3 คน ถึง 30 ม.ค. 2569 สมัครที่ https://x.org", 4000)).toBeNull();
    expect(checkTextRewrite(before, "รับสมัครทีมละ 4 คน ถึง 30 ม.ค. 2569 สมัครที่ https://x.org", 4000)).not.toBeNull();
    expect(checkTextRewrite(before, before + " ".repeat(10) + "ก".repeat(200), 4000)).not.toBeNull();
    expect(checkTextRewrite(before, "", 4000)).not.toBeNull();
  });
});
