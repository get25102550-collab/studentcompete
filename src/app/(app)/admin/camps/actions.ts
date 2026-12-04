"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { fieldErrorsFrom, friendlyDbError, type ActionState } from "@/lib/action";
import { bool, campSchema, list, str } from "@/lib/validation";
import { AI_FAILURE_TEXT, aiConfigured } from "@/lib/ai/gemini";
import { fetchPage } from "@/lib/fetch-page";
import { extractCamp } from "@/lib/ai/camps";
import { docFailureText, readDocInput } from "@/lib/admin-doc-import";
import type { DocImportInput } from "../ai-actions";
import { checkEnglish, englishFromForm, saveEnglishContent } from "@/lib/data/english-content";

const UUID = /^[0-9a-f-]{36}$/i;
const nOrNull = (v: string) => (v === "" ? null : v);

function revalidateCamps() {
  revalidatePath("/camps", "layout");
  revalidatePath("/explore/camps", "layout");
  revalidatePath("/admin/camps", "layout");
}

export async function saveCamp(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  const id = str(fd, "id");
  if (id && !UUID.test(id)) return { error: "ไม่พบค่ายนี้" };
  const parsed = campSchema.safeParse({
    title: str(fd, "title"), organizer: str(fd, "organizer"), category: str(fd, "category"), description: str(fd, "description"),
    deadline: str(fd, "deadline"), starts_on: str(fd, "starts_on"), ends_on: str(fd, "ends_on"), eligibility_levels: list(fd, "eligibility_levels"),
    min_year: nOrNull(str(fd, "min_year")), max_year: nOrNull(str(fd, "max_year")), eligibility_note: str(fd, "eligibility_note"),
    fee: nOrNull(str(fd, "fee")), seats: nOrNull(str(fd, "seats")),
    location_type: str(fd, "location_type"), location: str(fd, "location"), official_url: str(fd, "official_url"), poster_url: str(fd, "poster_url"),
    is_published: bool(fd, "is_published"), source_checked_at: str(fd, "source_checked_at"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const row = parsed.data;
  const english = englishFromForm(fd);
  const englishErrors = checkEnglish(english);
  if (englishErrors) return { fieldErrors: englishErrors };
  if (row.is_published && !row.source_checked_at) return { fieldErrors: { source_checked_at: "ระบุวันที่ตรวจสอบข้อมูลกับแหล่งทางการก่อนเผยแพร่" } };
  const values = {
    ...row, min_year: row.min_year ?? null, max_year: row.max_year ?? null, fee: row.fee ?? null, seats: row.seats ?? null,
    description: row.description ?? null, deadline: row.deadline ?? null, starts_on: row.starts_on ?? null, ends_on: row.ends_on ?? null,
    eligibility_note: row.eligibility_note ?? null, location: row.location ?? null, poster_url: row.poster_url ?? null, source_checked_at: row.source_checked_at ?? null,
  };
  const supabase = await createClient();
  let cid = id;
  if (id) {
    const { error } = await supabase.from("camps").update(values).eq("id", id);
    if (error) return { error: friendlyDbError(error) };
  } else {
    const { data, error } = await supabase.from("camps").insert({ ...values, created_by: user.id }).select("id").single();
    if (error || !data) return { error: friendlyDbError(error) };
    cid = data.id;
  }
  const note = await saveEnglishContent(supabase, "camps", cid, english);
  revalidateCamps();
  if (!id) redirect(`/admin/camps/${cid}?saved=1`);
  return { ok: true, message: `บันทึกแล้ว${note}` };
}

/** Quick publish / unpublish from the list. Publishing needs a "source checked" date. */
export async function setCampPublished(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  if (!UUID.test(id)) redirect("/admin/camps");
  const publish = str(fd, "publish") === "1";
  const supabase = await createClient();
  if (publish) {
    const { data: c } = await supabase.from("camps").select("source_checked_at").eq("id", id).maybeSingle();
    if (!c?.source_checked_at) redirect(`/admin/camps/${id}?needcheck=1`);
  }
  await supabase.from("camps").update({ is_published: publish }).eq("id", id);
  revalidateCamps();
  redirect(`/admin/camps?${publish ? "published" : "unpublished"}=1`);
}

export async function deleteCamp(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  if (!UUID.test(id)) redirect("/admin/camps");
  const supabase = await createClient();
  await supabase.from("camps").delete().eq("id", id);
  revalidateCamps();
  redirect("/admin/camps?deleted=1");
}

/** AI reads an announcement page and creates an unpublished draft for the admin to check. */
export async function importCampFromUrl(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const url = str(fd, "url");
  if (!/^https?:\/\/\S+$/i.test(url)) return { fieldErrors: { url: "ใส่ลิงก์ที่ขึ้นต้นด้วย http:// หรือ https://" } };
  const supabase = await createClient();
  const { data: dup } = await supabase.from("camps").select("id").eq("official_url", url).limit(1).maybeSingle();
  if (dup) redirect(`/admin/camps/${dup.id}?exists=1`);
  const page = await fetchPage(url);
  if (!page.ok) return { error: `อ่านหน้าเว็บไม่สำเร็จ: ${page.error}` };
  const r = await extractCamp(user.id, page);
  if (!r.ok) return { error: AI_FAILURE_TEXT[r.reason] };
  if (!r.isCamp) return { error: "AI อ่านแล้วไม่พบประกาศรับสมัครค่ายวิชาการในหน้านี้ ลองวางลิงก์หน้ารับสมัครโดยตรง" };
  const f = r.data;
  if (f.title.length < 3 || f.organizer.length < 2) return { error: "ข้อมูลไม่พอสร้างค่าย (ต้องมีชื่อและผู้จัด) เพิ่มเองด้วยปุ่ม “เพิ่มค่าย” แทน" };
  const { data, error } = await supabase.from("camps").insert({ ...f, is_published: false, created_by: user.id }).select("id").single();
  if (error || !data) return { error: friendlyDbError(error) };
  revalidateCamps();
  redirect(`/admin/camps/${data.id}?imported=1`);
}

/** AI reads an uploaded file (deleted right after) or pasted text and creates an unpublished draft. */
export async function importCampFromDoc(input: DocImportInput): Promise<ActionState> {
  const { user } = await requireAdmin();
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const r = await readDocInput(user.id, input ?? {});
  if (!r.ok) return r.field ? { fieldErrors: { [r.field]: r.error } } : { error: r.error };
  const res = await extractCamp(user.id, r.doc);
  if (!res.ok) return { error: docFailureText(res.reason) };
  if (!res.isCamp) return { error: "AI อ่านแล้วไม่พบประกาศรับสมัครค่ายวิชาการในเอกสารนี้" };
  const f = res.data;
  if (f.title.length < 3 || f.organizer.length < 2) return { error: "ข้อมูลไม่พอสร้างค่าย (ต้องมีชื่อและผู้จัด) เพิ่มเองด้วยปุ่ม “เพิ่มค่าย” แทน" };
  if (!/^https?:\/\//i.test(f.official_url)) return { fieldErrors: { link: "ไม่พบลิงก์ทางการในเอกสาร ใส่ลิงก์หน้ารับสมัครหรือเว็บไซต์ผู้จัดแล้วลองใหม่" } };
  const supabase = await createClient();
  const { data: dup } = await supabase.from("camps").select("id").eq("official_url", f.official_url).eq("title", f.title).limit(1).maybeSingle();
  if (dup) redirect(`/admin/camps/${dup.id}?exists=1`);
  const { data, error } = await supabase.from("camps").insert({ ...f, is_published: false, created_by: user.id }).select("id").single();
  if (error || !data) return { error: friendlyDbError(error) };
  revalidateCamps();
  redirect(`/admin/camps/${data.id}?imported=1`);
}
