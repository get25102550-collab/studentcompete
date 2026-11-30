"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOnboardedUser } from "@/lib/auth";
import { fieldErrorsFrom, friendlyDbError, type ActionState } from "@/lib/action";
import { achievementSchema, bool, certificateSchema, entrySchema, evidenceSchema, list, projectSchema, str } from "@/lib/validation";
import { validateUpload } from "@/lib/uploads";

const TABLES = ["projects", "competition_entries", "achievements", "certificates", "skill_evidence"] as const;
type Table = (typeof TABLES)[number];
const FILE_COL: Partial<Record<Table, "image_path" | "file_path">> = { projects: "image_path", certificates: "file_path", skill_evidence: "file_path" };
const done = (message: string): ActionState => { revalidatePath("/portfolio", "layout"); return { ok: true, message }; };

async function upload(fd: FormData, userId: string, field = "file") {
  const file = fd.get(field) as File | null;
  const v = await validateUpload(file, "portfolio", userId);
  if (!v) return { path: null as string | null };
  if (!v.ok) return { error: v.error };
  const supabase = await createClient();
  const up = await supabase.storage.from("portfolio").upload(v.path, file!, { contentType: v.contentType });
  if (up.error) return { error: "อัปโหลดไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง" };
  return { path: v.path };
}

async function linkEvidence(userId: string, skillIds: number[], kind: "project" | "certificate" | "competition", title: string, isPublic: boolean, ref: { project_id?: string; certificate_id?: string; competition_entry_id?: string }) {
  if (!skillIds.length) return;
  const supabase = await createClient();
  await supabase.from("skill_evidence").insert(skillIds.map((skill_id) => ({ user_id: userId, skill_id, kind, title: title.slice(0, 160), is_public: isPublic, ...ref })));
}

export async function createProject(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = projectSchema.safeParse({ title: str(fd, "title"), description: str(fd, "description"), role: str(fd, "role"), url: str(fd, "url"), started_on: str(fd, "started_on"), ended_on: str(fd, "ended_on"), is_public: bool(fd, "is_public"), skill_ids: list(fd, "skill_ids") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const { skill_ids, ...row } = parsed.data;
  if (row.started_on && row.ended_on && row.started_on > row.ended_on) return { fieldErrors: { ended_on: "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม" } };
  const up = await upload(fd, user.id, "image");
  if ("error" in up) return { fieldErrors: { image: up.error! } };
  if (up.path && !up.path.match(/\.(jpg|png|webp)$/)) {
    const supabase = await createClient();
    await supabase.storage.from("portfolio").remove([up.path]);
    return { fieldErrors: { image: "รูปภาพต้องเป็น JPG, PNG หรือ WebP" } };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").insert({ ...row, image_path: up.path, user_id: user.id }).select("id").single();
  if (error || !data) { if (up.path) await supabase.storage.from("portfolio").remove([up.path]); return { error: friendlyDbError(error) }; }
  await linkEvidence(user.id, skill_ids, "project", row.title, row.is_public, { project_id: data.id });
  return done("เพิ่มโครงงานแล้ว");
}

export async function createEntry(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = entrySchema.safeParse({ competition_name: str(fd, "competition_name"), entered_on: str(fd, "entered_on"), team_name: str(fd, "team_name"), result: str(fd, "result"), is_public: bool(fd, "is_public"), skill_ids: list(fd, "skill_ids") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const { skill_ids, ...row } = parsed.data;
  const cid = str(fd, "competition_id");
  const supabase = await createClient();
  const { data, error } = await supabase.from("competition_entries").insert({ ...row, competition_id: /^[0-9a-f-]{36}$/i.test(cid) ? cid : null, user_id: user.id }).select("id").single();
  if (error || !data) return { error: friendlyDbError(error) };
  await linkEvidence(user.id, skill_ids, "competition", row.competition_name, row.is_public, { competition_entry_id: data.id });
  return done("บันทึกการแข่งขันแล้ว");
}

export async function createAchievement(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = achievementSchema.safeParse({ title: str(fd, "title"), issuer: str(fd, "issuer"), awarded_on: str(fd, "awarded_on"), description: str(fd, "description"), is_public: bool(fd, "is_public") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("achievements").insert({ ...parsed.data, user_id: user.id });
  if (error) return { error: friendlyDbError(error) };
  return done("เพิ่มผลสอบแข่งขันแล้ว");
}

export async function createCertificate(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = certificateSchema.safeParse({ title: str(fd, "title"), issuer: str(fd, "issuer"), issued_on: str(fd, "issued_on"), credential_url: str(fd, "credential_url"), is_public: bool(fd, "is_public"), skill_ids: list(fd, "skill_ids") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const { skill_ids, ...row } = parsed.data;
  const up = await upload(fd, user.id);
  if ("error" in up) return { fieldErrors: { file: up.error! } };
  const supabase = await createClient();
  const { data, error } = await supabase.from("certificates").insert({ ...row, file_path: up.path, user_id: user.id }).select("id").single();
  if (error || !data) { if (up.path) await supabase.storage.from("portfolio").remove([up.path]); return { error: friendlyDbError(error) }; }
  await linkEvidence(user.id, skill_ids, "certificate", row.title, row.is_public, { certificate_id: data.id });
  return done("เพิ่มใบประกาศแล้ว");
}

export async function createEvidence(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = evidenceSchema.safeParse({ skill_id: str(fd, "skill_id"), kind: str(fd, "kind") || "other", title: str(fd, "title"), description: str(fd, "description"), url: str(fd, "url"), is_public: bool(fd, "is_public") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  if (parsed.data.kind === "practical_task") return { fieldErrors: { kind: "งานปฏิบัติจริงต้องส่งผ่านหน้าแบบประเมิน" } };
  const up = await upload(fd, user.id);
  if ("error" in up) return { fieldErrors: { file: up.error! } };
  const supabase = await createClient();
  const { error } = await supabase.from("skill_evidence").insert({ ...parsed.data, file_path: up.path, user_id: user.id });
  if (error) { if (up.path) await supabase.storage.from("portfolio").remove([up.path]); return { error: friendlyDbError(error) }; }
  return done("เพิ่มหลักฐานพิสูจน์ทักษะแล้ว");
}

function tableOf(fd: FormData): Table | null {
  const t = str(fd, "table");
  return (TABLES as readonly string[]).includes(t) ? (t as Table) : null;
}

export async function setItemVisibility(fd: FormData) {
  const { user } = await requireOnboardedUser();
  const table = tableOf(fd);
  if (!table) return;
  const supabase = await createClient();
  await supabase.from(table).update({ is_public: str(fd, "public") === "1" }).eq("id", str(fd, "id")).eq("user_id", user.id);
  revalidatePath("/portfolio", "layout");
}

export async function deleteItem(fd: FormData) {
  const { user } = await requireOnboardedUser();
  const table = tableOf(fd);
  if (!table) return;
  const supabase = await createClient();
  const col = FILE_COL[table];
  const { data } = await supabase.from(table).delete().eq("id", str(fd, "id")).eq("user_id", user.id).select(col ?? "id");
  const path = col ? (data?.[0] as Record<string, string | null> | undefined)?.[col] : null;
  if (path) await supabase.storage.from("portfolio").remove([path]);
  revalidatePath("/portfolio", "layout");
}
