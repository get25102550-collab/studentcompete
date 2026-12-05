import type { z } from "zod";

export type ActionState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
};

export const initialState: ActionState = {};

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** True when the database does not have the column yet (migration not applied). */
export function isMissingColumn(err: { message?: string; code?: string } | null | undefined, column: string) {
  return !!err && (err.code === "42703" || err.code === "PGRST204") && (err.message ?? "").includes(column);
}

export const NAME_IN_USE = "ชื่อ-นามสกุลนี้มีบัญชีอื่นใช้อยู่แล้ว";

/** The unique index that allows one account per full name. */
export function isNameConflict(err: { message?: string; code?: string } | null | undefined) {
  return err?.code === "23505" && /profiles_full_name_(key_)?unique/.test(err.message ?? "");
}

/** The database refused a name that is not a real first + last name (migration 35). */
export function isRealNameRejected(err: { message?: string; code?: string } | null | undefined) {
  return err?.code === "23514" && /profiles_full_name_real/.test(err.message ?? "");
}

export const USERNAME_IN_USE = "ชื่อผู้ใช้นี้มีคนใช้แล้ว ลองชื่ออื่น";

export function isUsernameConflict(err: { message?: string; code?: string } | null | undefined) {
  return err?.code === "23505" && /profiles_username_unique/.test(err.message ?? "");
}

/** The name other students see: the username when the person chose to show it. */
export function displayName(p: { full_name?: string | null; username?: string | null; show_username?: boolean | null } | null | undefined) {
  if (!p) return null;
  return p.show_username && p.username ? p.username : p.full_name ?? null;
}

/** Map Postgres/PostgREST errors to safe, user-facing Thai messages. */
export function friendlyDbError(err: { message?: string; code?: string } | null | undefined): string {
  if (!err) return "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
  const m = err.message ?? "";
  if (err.code === "23505") return "ข้อมูลนี้มีอยู่แล้ว";
  if (err.code === "42501" || /row-level security/i.test(m)) return "คุณไม่มีสิทธิ์ดำเนินการนี้";
  if (err.code === "23514") return "ข้อมูลไม่ผ่านเงื่อนไขที่กำหนด ตรวจสอบรูปแบบและความยาวอีกครั้ง";
  // Known messages raised by our own SQL functions are safe to show.
  const known: Record<string, string> = {
    "Team is full": "ทีมเต็มแล้ว",
    "Only the team owner can decide applications": "เฉพาะหัวหน้าทีมเท่านั้นที่ตัดสินคำขอได้",
    "This application has already been decided": "คำขอนี้ได้รับการตัดสินแล้ว",
    "This invitation has already been answered": "คำเชิญนี้ได้รับการตอบแล้ว",
    "Invitation not found": "ไม่พบคำเชิญ",
    "Application not found": "ไม่พบคำขอ",
    "No pending application to withdraw": "ไม่มีคำขอที่รอดำเนินการ",
    "No pending invitation to cancel": "ไม่มีคำเชิญที่รอดำเนินการ",
    "The owner cannot leave the team. Delete the team instead.": "หัวหน้าทีมออกจากทีมไม่ได้ ให้ลบทีมแทน",
    "You are not a member of this team": "คุณไม่ได้เป็นสมาชิกทีมนี้",
    "Only the team owner can remove members": "เฉพาะหัวหน้าทีมเท่านั้นที่นำสมาชิกออกได้",
    "Assignee must be a member of this team": "ผู้รับผิดชอบต้องเป็นสมาชิกทีม",
    "Member not found": "ไม่พบสมาชิก",
  };
  for (const [k, v] of Object.entries(known)) if (m.includes(k)) return v;
  console.error("[db]", err.code, m);
  return "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
}
