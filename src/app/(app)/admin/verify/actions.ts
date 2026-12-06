"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { AI_FAILURE_TEXT, aiConfigured } from "@/lib/ai/gemini";
import { runVerificationBatch, setApproval } from "@/lib/competitions/verify";
import type { ActionState } from "@/lib/action";

async function run(ids?: string[]): Promise<ActionState> {
  const { user } = await requireAdmin();
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  let db;
  try { db = createAdminClient(); } catch { return { error: "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า SUPABASE_SECRET_KEY" }; }
  try {
    const s = await runVerificationBatch(db, { userId: user.id, db, rateLimit: 300 }, { ids, max: ids ? ids.length : 5, budgetMs: 200_000 });
    revalidatePath("/admin/verify");
    revalidatePath("/admin");
    if (!s.checked.length && ids) return { error: "รายการนี้อนุมัติแล้ว ยกเลิกอนุมัติก่อนถ้าต้องการให้ AI ตรวจใหม่" };
    if (!s.checked.length) return s.stopped ? { error: s.stopped === "time" ? "หมดเวลาก่อนตรวจเสร็จ ลองอีกครั้ง" : s.stopped } : { ok: true, message: "ไม่มีรายการที่ต้องตรวจ ข้อมูลทุกรายการตรวจแล้วและยังไม่ถูกแก้ไข" };
    const bad = s.checked.filter((c) => c.status === "mismatch" || c.status === "missing").length;
    return { ok: true, message: `ตรวจแล้ว ${s.checked.length} รายการ${bad ? ` · พบปัญหา ${bad} รายการ` : ""}${s.left > 0 && !ids ? ` · เหลืออีก ${s.left} รายการ กดอีกครั้งเพื่อทำต่อ` : ""}` };
  } catch (e) {
    console.error("[admin verify]", (e as Error).message);
    return { error: "ตรวจไม่สำเร็จ กรุณาลองใหม่" };
  }
}

export async function verifyPending(): Promise<ActionState> { return run(); }

export async function verifyOne(id: string): Promise<ActionState> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "ไม่พบการแข่งขัน" };
  return run([id]);
}

/** Admin confirms the data is right; the AI will not check this competition again until the approval is removed. */
export async function setVerifyApproval(id: string, approve: boolean): Promise<ActionState> {
  const { user } = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "ไม่พบการแข่งขัน" };
  try {
    await setApproval(createAdminClient(), id, approve ? { at: new Date().toISOString(), by: user.id } : null);
  } catch (e) {
    console.error("[admin verify approve]", (e as Error).message);
    return { error: "บันทึกไม่สำเร็จ กรุณาลองใหม่" };
  }
  revalidatePath("/admin/verify");
  revalidatePath("/admin");
  return { ok: true, message: approve ? "อนุมัติแล้ว AI จะไม่ตรวจรายการนี้ซ้ำ" : "ยกเลิกอนุมัติแล้ว" };
}
