/**
 * Rules for a real first + last name (Thai or English). The same rules live in
 * the database as public.is_real_full_name() (migration 20261206000035), so a
 * name the app accepts is never refused by the database. Keep them in step.
 */

/** Shown when a name fails the rules. Points people who want a nickname to the username field. */
export const REAL_NAME_MESSAGE =
  "กรอกชื่อจริงและนามสกุลจริง เว้นวรรคระหว่างชื่อกับนามสกุล เช่น สมชาย ใจดี (ไม่ต้องใส่คำนำหน้า) ถ้าอยากให้เพื่อนเห็นชื่อเล่น ตั้ง \"ชื่อผู้ใช้\" ได้ในหน้าโปรไฟล์";

const THAI = /^[ก-ฺเ-๎]+$/;
const ENGLISH = /^[A-Za-z][A-Za-z.'-]*$/;
/** Words that are not a person's name (placeholders, the site's own name, roles). */
const NOT_A_NAME = new Set([
  "student", "students", "compete", "competition", "studentcompete", "test", "tester", "testing",
  "admin", "administrator", "user", "username", "example", "demo", "name", "firstname", "lastname", "null", "none",
  "ทดสอบ", "นักเรียน", "นักศึกษา", "แอดมิน", "ผู้ใช้", "ชื่อ", "นามสกุล", "ไม่มี",
]);
/** Title words people type before their name. */
const TITLES = new Set([
  "นาย", "นาง", "นางสาว", "น.ส.", "นส.", "ด.ช.", "ด.ญ.", "เด็กชาย", "เด็กหญิง",
  "mr", "mr.", "mrs", "mrs.", "ms", "ms.", "miss", "master",
]);
const GLUED_TITLE = /^(นางสาว|เด็กชาย|เด็กหญิง)/;

/** Collapse spaces and remove invisible characters. */
export function cleanName(n: string) {
  return n.replace(/[​-‍⁠﻿]/g, "").trim().replace(/\s+/g, " ");
}

/** Why a name is not a real full name, or null when it is fine. */
export function realNameProblem(raw: string | null | undefined): string | null {
  const n = cleanName(raw ?? "");
  if (!n) return "กรอกชื่อ-นามสกุล";
  const parts = n.split(" ");
  if (parts.length < 2) return "กรอกทั้งชื่อและนามสกุล โดยเว้นวรรคระหว่างกัน เช่น สมชาย ใจดี";
  const lower = parts.map((p) => p.toLowerCase());
  if (TITLES.has(lower[0]) || GLUED_TITLE.test(parts[0])) return "ไม่ต้องใส่คำนำหน้า (นาย นางสาว ด.ช. ฯลฯ) กรอกเฉพาะชื่อและนามสกุล";
  const thai = parts.every((p) => THAI.test(p));
  const english = parts.every((p) => ENGLISH.test(p));
  if (!thai && !english) return "ใช้ตัวอักษรภาษาไทยล้วนหรือภาษาอังกฤษล้วน ห้ามมีตัวเลข สัญลักษณ์ หรือปนสองภาษา";
  if (lower.some((p) => NOT_A_NAME.has(p.replace(/[.'-]/g, "")))) return REAL_NAME_MESSAGE;
  const letters = (p: string) => p.replace(/[.'-]/g, "");
  // First and last name need 2+ letters; a middle initial such as "F." is fine.
  if (letters(parts[0]).length < 2 || letters(parts[parts.length - 1]).length < 2 || parts.some((p) => !letters(p)))
    return "ชื่อและนามสกุลต้องยาวอย่างน้อยส่วนละ 2 ตัวอักษร";
  if (parts.some((p) => letters(p).length >= 2 && /^(.)\1+$/u.test(letters(p).toLowerCase()))) return REAL_NAME_MESSAGE;
  return null;
}

/**
 * Key used to spot the same name typed differently: lower case, no spaces,
 * no invisible characters, no . ' -. Same as public.name_key() in the database.
 */
export function nameKey(n: string) {
  return cleanName(n).toLowerCase().replace(/[\s.'-]/g, "");
}
