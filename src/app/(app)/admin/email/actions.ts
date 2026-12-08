"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { fieldErrorsFrom, type ActionState } from "@/lib/action";
import { bool, str } from "@/lib/validation";
import { SITE_URL } from "@/lib/env";
import { announcementEmail } from "@/lib/email/templates";
import { sampleEmails } from "@/lib/email/samples";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { prefsUrl, runInterestTeams, sendAnnouncement, unsubscribeUrl } from "@/lib/email/jobs";

const announcementSchema = z.object({
  subject: z.string().trim().min(3, "หัวข้ออย่างน้อย 3 ตัวอักษร").max(150, "หัวข้อยาวเกิน 150 ตัวอักษร"),
  body: z.string().trim().min(1, "กรอกเนื้อหา").max(8000, "เนื้อหายาวเกิน 8,000 ตัวอักษร"),
  audience: z.enum(["all", "high_school", "university"]),
  link_url: z.union([z.literal(""), z.string().trim().regex(/^https:\/\/\S+$/, "ลิงก์ต้องขึ้นต้นด้วย https://")]),
  link_label: z.string().trim().max(40, "ข้อความปุ่มยาวเกิน 40 ตัวอักษร"),
});

function read(fd: FormData) {
  return announcementSchema.safeParse({
    subject: str(fd, "subject"), body: str(fd, "body"), audience: str(fd, "audience") || "all",
    link_url: str(fd, "link_url"), link_label: str(fd, "link_label"),
  });
}

const NO_KEY = "ยังไม่ได้ตั้งค่าบริการส่งอีเมล (RESEND_API_KEY) ใน Vercel จึงยังส่งจริงไม่ได้";

/** Send the draft to the admin's own inbox only. */
async function sendTestAnnouncement(fd: FormData): Promise<ActionState> {
  const { user, profile } = await requireAdmin();
  const parsed = read(fd);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!emailConfigured()) return { error: NO_KEY };
  const db = createAdminClient();
  const { data: prefs } = await db.from("email_preferences").select("unsubscribe_token").eq("user_id", user.id).single();
  const t = prefs?.unsubscribe_token ?? "";
  const a = parsed.data;
  const r = await sendEmail({
    ...announcementEmail({ name: profile.full_name?.split(/\s+/)[0] ?? null, siteUrl: SITE_URL, prefsUrl: prefsUrl(t), unsubscribeUrl: unsubscribeUrl(t, "announcement"),
      subject: `[ทดสอบ] ${a.subject}`, body: a.body, linkUrl: a.link_url || null, linkLabel: a.link_label || null }),
    to: user.email!, tag: "test",
  });
  return r.ok ? { ok: true, message: `ส่งอีเมลทดสอบไปที่ ${user.email} แล้ว` } : { error: `ส่งไม่สำเร็จ: ${r.error}` };
}

/** Send the announcement to every student who has announcements switched on. */
export async function publishAnnouncement(_: ActionState, fd: FormData): Promise<ActionState> {
  if (str(fd, "mode") === "test") return sendTestAnnouncement(fd);
  const { user } = await requireAdmin();
  const parsed = read(fd);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!bool(fd, "confirm")) return { fieldErrors: { confirm: "ติ๊กยืนยันก่อนส่งจริง" } };
  if (!emailConfigured()) return { error: NO_KEY };
  const db = createAdminClient();
  const a = parsed.data;
  const { data: row, error } = await db.from("email_announcements").insert({
    subject: a.subject, body: a.body, audience: a.audience, link_url: a.link_url || null, link_label: a.link_label || null, created_by: user.id,
  }).select("id").single();
  if (error || !row) return { error: "บันทึกประกาศไม่สำเร็จ ตรวจสอบว่ารัน migration อีเมลแล้ว" };
  try {
    const r = await sendAnnouncement(db, row.id);
    revalidatePath("/admin/email");
    return { ok: true, message: `ส่งแล้ว ${r.sent} คน${r.failed ? ` · ไม่สำเร็จ ${r.failed} คน` : ""}` };
  } catch (e) {
    console.error("[announcement]", (e as Error).message);
    await db.from("email_announcements").update({ status: "failed", finished_at: new Date().toISOString() }).eq("id", row.id);
    revalidatePath("/admin/email");
    return { error: "ส่งไม่สำเร็จ ลองใหม่อีกครั้ง (คนที่ได้รับแล้วจะไม่ได้รับซ้ำ)" };
  }
}

/** Send the four example emails to the admin, to check how they look in a real inbox. */
export async function sendSamplesToMe(): Promise<ActionState> {
  const { user, profile } = await requireAdmin();
  if (!emailConfigured()) return { error: NO_KEY };
  const samples = sampleEmails(SITE_URL, profile.full_name?.split(/\s+/)[0] ?? undefined);
  let ok = 0;
  for (const m of Object.values(samples)) {
    const r = await sendEmail({ ...m, subject: `[ตัวอย่าง] ${m.subject}`, to: user.email!, tag: "test" });
    if (r.ok) ok++;
  }
  return ok ? { ok: true, message: `ส่งตัวอย่าง ${ok} ฉบับไปที่ ${user.email} แล้ว` } : { error: "ส่งตัวอย่างไม่สำเร็จ" };
}

/** Send "a team is recruiting for a competition that matches your interests" now, instead of waiting for the 09:00 run. */
export async function sendInterestTeamsNow(): Promise<ActionState> {
  await requireAdmin();
  if (!emailConfigured()) return { error: NO_KEY };
  try {
    const r = await runInterestTeams(createAdminClient());
    revalidatePath("/admin/email");
    const waiting = "waiting" in r && r.waiting ? ` อีก ${r.waiting} คนจะได้รับในรอบถัดไป (จำกัดต่อรอบเพื่อไม่เกินโควตา)` : "";
    return r.recipients
      ? { ok: true, message: `ส่งแล้ว ${r.sent} ฉบับ จากทีมที่เปิดรับ ${r.teams} ทีม${r.failed ? ` (ไม่สำเร็จ ${r.failed})` : ""}${waiting}` }
      : { ok: true, message: `ไม่มีใครต้องได้รับเพิ่ม (ทีมที่เปิดรับ ${r.teams} ทีม ทุกคนที่ตรงได้รับแจ้งแล้ว)` };
  } catch (e) {
    console.error("[interest teams now]", (e as Error).message);
    return { error: "ส่งไม่สำเร็จ ลองใหม่อีกครั้ง (คนที่ได้รับแล้วจะไม่ได้รับซ้ำ)" };
  }
}
