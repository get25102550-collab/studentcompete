import "server-only";
import { z } from "zod";
import { generateStructured, type AiFailure } from "./gemini";
import type { EntryKind } from "@/lib/catalog/options";

/* ---------------------------------------------------------------------------
   New entries for the pick lists and the skill catalog. The AI only proposes;
   the duplicate check and an admin's approval come after.
   ------------------------------------------------------------------------- */

export const proposalSchema = z.object({
  entries: z.array(z.object({
    name_th: z.string().min(1).max(120),
    name_en: z.string().min(1).max(120),
    description_th: z.string().max(300),
    domain_code: z.string().max(40),
    reason: z.string().min(1).max(300),
    // the existing entry the AI itself thinks is closest ("" when none)
    closest_existing: z.string().max(120),
  })).max(8),
});
export type Proposal = z.infer<typeof proposalSchema>["entries"][number];

const WHAT: Record<EntryKind, string> = {
  career: "อาชีพหรือสายงานที่นักเรียนมัธยมและนักศึกษาอาจสนใจ (ใช้ให้นักเรียนเลือกในโปรไฟล์ และใช้แนะนำการแข่งขัน)",
  skill_goal: "ทักษะที่นักเรียนอยากพัฒนา (ชื่อสั้น 1–4 คำ ใช้ให้นักเรียนเลือกในโปรไฟล์)",
  comp_category: "หมวดหมู่ของการแข่งขัน (ชื่อภาษาอังกฤษสั้น 1–3 คำ แบบเดียวกับรายการเดิม เช่น \"Data & AI\")",
  skill: "ทักษะในคลังทักษะที่ใช้คำนวณความพร้อมของนักเรียนต่อการแข่งขัน ต้องวัดผลได้ด้วยหลักฐานหรืองาน และต้องอยู่ในหมวด domain_code ที่มีใน INPUT.domains",
};

function instruction(kind: EntryKind, max: number) {
  return `เสนอรายการใหม่สำหรับรายการ "${WHAT[kind]}" ไม่เกิน ${max} รายการ
- ดู INPUT.existing ก่อนเสมอ ห้ามเสนอรายการที่ซ้ำหรือมีความหมายเดียวกับรายการเดิม (รวมคำพ้อง ตัวย่อ ภาษาไทย/อังกฤษของสิ่งเดียวกัน หรือเป็นแค่ส่วนย่อยที่แคบเกินไปของรายการเดิม)
- เสนอเฉพาะรายการที่มีหลักฐานจาก INPUT.signals (การแข่งขันในระบบ หรือสิ่งที่นักเรียนพิมพ์เอง) หรือ INPUT.hint ว่ามีคนต้องการจริง
- closest_existing: ชื่อรายการเดิมที่ใกล้ที่สุดตามที่ปรากฏใน INPUT.existing ถ้าไม่มีอะไรใกล้เลยให้ส่ง ""
- reason: เหตุผล 1 ประโยค อ้างอิงสัญญาณที่พบ
- name_th และ name_en ต้องหมายถึงสิ่งเดียวกัน
- description_th และ domain_code ใช้เฉพาะรายการประเภททักษะในคลัง นอกนั้นส่ง ""
- ถ้าไม่มีรายการที่ควรเพิ่มจริง ให้ส่ง entries เป็น [] ดีกว่าเสนอรายการที่ไม่จำเป็น`;
}

export async function proposeEntries(userId: string, kind: EntryKind, input: { existing: string[]; signals: unknown; hint?: string; domains?: unknown }, max = 6):
  Promise<{ ok: true; entries: Proposal[]; model: string } | { ok: false; reason: AiFailure }> {
  const res = await generateStructured({
    userId, feature: `catalog_${kind}`, schema: proposalSchema, instruction: instruction(kind, max), input,
  });
  if (!res.ok) return res;
  return { ok: true, entries: res.data.entries.slice(0, max), model: res.model };
}
