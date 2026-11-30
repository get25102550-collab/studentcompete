"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOnboardedUser } from "@/lib/auth";
import type { ActionState } from "@/lib/action";
import { str } from "@/lib/validation";
import { bankReady } from "@/lib/question-bank/db";
import { answerQuestion, startBankAttempt } from "@/lib/question-bank/assessment-service";

const UUID = /^[0-9a-f-]{36}$/i;

export async function startBankAttemptAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  if (!(await bankReady())) return { error: "ระบบนี้ยังไม่เปิดใช้งาน" };
  const blueprintId = Number(str(fd, "blueprint_id"));
  if (!Number.isInteger(blueprintId)) return { error: "ไม่พบแบบประเมินนี้" };
  // User id always comes from the verified session.
  const res = await startBankAttempt(createAdminClient(), user.id, blueprintId);
  if (!res.ok) return { error: res.error };
  redirect(`/assessments/bank/${res.attemptId}`);
}

export async function answerBankAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const attemptId = str(fd, "attempt_id");
  const position = Number(str(fd, "position"));
  if (!UUID.test(attemptId) || !Number.isInteger(position)) return { error: "ไม่พบแบบประเมินนี้" };
  const skip = str(fd, "intent") === "skip";
  const choice = skip ? null : str(fd, "choice");
  if (!skip && !/^[a-e]$/.test(choice ?? "")) return { error: "เลือกคำตอบ หรือกด \"ข้าม\"" };
  const res = await answerQuestion(createAdminClient(), user.id, attemptId, position, choice);
  if (!res.ok) return { error: res.error };
  if (res.finished) revalidatePath("/", "layout");
  const { data: a } = await createAdminClient().from("bank_attempts").select("mode").eq("id", attemptId).single();
  redirect(`/assessments/bank/${attemptId}${a?.mode === "practice" ? `?fb=${position}` : ""}`);
}
