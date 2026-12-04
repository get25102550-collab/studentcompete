"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "@/lib/action";
import { aiConfigured, AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import { applyAllPending, applyRewrite, KINDS, rejectRewrite, resetKind, rewritesReady, runMessage, runRewriteBatch, undoRewrite } from "@/lib/thai-rewrite/service";

const NOT_READY = "ยังไม่ได้สร้างตาราง thai_rewrites ในฐานข้อมูล (รัน SQL migration 20261205000031 ก่อน)";
const PATHS = ["/admin/thai-rewrite", "/competitions", "/explore", "/camps", "/admin/questions"];
const refresh = () => { for (const p of PATHS) revalidatePath(p, "layout"); };

async function ctx() {
  const { user } = await requireAdmin();
  const admin = createAdminClient();
  return (await rewritesReady(admin)) ? { user, admin } : null;
}

export async function runRewriteAction(): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const r = await runRewriteBatch(c.admin, c.user.id);
  revalidatePath("/admin/thai-rewrite");
  if (!r.questions && !r.texts && r.stoppedBy) return { error: AI_FAILURE_TEXT[r.stoppedBy] };
  return { ok: true, message: runMessage(r) };
}

/**
 * Check one kind only, with a stricter instruction (the admin picked this kind because it still reads oddly).
 * With recheck, first forget earlier "nothing to fix" / "failed" results so those items are read again.
 */
export async function runKindAction(kind: string, recheck: boolean): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const table = KINDS.find((k) => k === kind);
  if (!table) return { error: "ไม่รู้จักประเภทข้อมูลนี้" };
  if (recheck) await resetKind(c.admin, table);
  const r = await runRewriteBatch(c.admin, c.user.id, { only: table, strict: true });
  revalidatePath("/admin/thai-rewrite");
  if (!r.questions && !r.texts && r.stoppedBy) return { error: AI_FAILURE_TEXT[r.stoppedBy] };
  return { ok: true, message: runMessage(r) };
}

export async function applyAllAction(): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  const r = await applyAllPending(c.admin, c.user.id);
  refresh();
  return { ok: true, message: `ใช้ฉบับแก้แล้ว ${r.ok} รายการ${r.failed ? ` · ${r.failed} รายการใช้ไม่ได้ (ดูหมายเหตุในแท็บ "ไม่ได้ใช้")` : ""}` };
}

async function one(fd: FormData, run: typeof applyRewrite) {
  const c = await ctx();
  const id = String(fd.get("id") ?? "");
  if (!c || !/^[0-9a-f-]{36}$/i.test(id)) return;
  await run(c.admin, c.user.id, id);
  refresh();
}

export async function applyOneAction(fd: FormData) { await one(fd, applyRewrite); }
export async function rejectOneAction(fd: FormData) { await one(fd, rejectRewrite); }
export async function undoOneAction(fd: FormData) { await one(fd, undoRewrite); }
