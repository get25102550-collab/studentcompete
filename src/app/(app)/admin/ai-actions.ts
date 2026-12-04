"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { getCatalog } from "@/lib/data/skills";
import { friendlyDbError, type ActionState } from "@/lib/action";
import { str } from "@/lib/validation";
import { AI_FAILURE_TEXT, aiConfigured, type AiFailure } from "@/lib/ai/gemini";
import { analyzeCompetitionSkills, extractCompetition, type CleanSuggestions, type ExtractedCompetition } from "@/lib/ai/competitions";
import { findNewCompetitionPages, importCompetitionPage } from "@/lib/competitions/discovery";
import { competitionsMissingSkills, createCatalogSkill, storeSkillSuggestions } from "./ai-store";
import { getOptionLists } from "@/lib/catalog/options";
import { docFailureText, prepareDocUploadFor, readDocInput } from "@/lib/admin-doc-import";

// Web search uses Gemini's Google Search grounding, which free-tier keys have no quota for.
const SEARCH_FAILURE_TEXT: Partial<Record<AiFailure, string>> = {
  rate_limited: "ค้นหาอัตโนมัติไม่ได้: คีย์ Gemini นี้ไม่มีโควตาสำหรับการค้นหาผ่าน Google (ต้องเปิด billing ใน Google AI Studio) ระหว่างนี้ใช้ช่อง \"จากลิงก์\" แทนได้",
  error: "ค้นหาอัตโนมัติไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้ช่อง \"จากลิงก์\" แทน",
};

const UUID = /^[0-9a-f-]{36}$/i;

/* ----------------------------- skill suggestions ----------------------------- */

/**
 * Analyse, in one click, competitions that have no skills yet (a few per click so the
 * request stays short). Results are pending suggestions for admin approval.
 */
export async function analyzeMissingSkills(): Promise<ActionState> {
  const { user } = await requireAdmin();
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const todo = await competitionsMissingSkills();
  if (!todo.length) return { ok: true, message: "ทุกการแข่งขันมีทักษะหรือคำแนะนำจาก AI แล้ว" };
  const supabase = await createClient();
  const { domains } = await getCatalog();
  const batch = todo.slice(0, 8);
  let analysed = 0, suggested = 0, failure: AiFailure | null = null;
  for (let i = 0; i < batch.length; i += 4) {
    const results = await Promise.all(batch.slice(i, i + 4).map(async (c) => {
      const res = await analyzeCompetitionSkills(user.id, c, domains, 500);
      if (!res.ok) return { failure: res.reason };
      const n = await storeSkillSuggestions(supabase, c.id, res.data, res.model);
      return { count: n.count };
    }));
    for (const r of results) {
      if ("failure" in r) failure = r.failure ?? "error";
      else { analysed++; suggested += r.count ?? 0; }
    }
    if (failure === "rate_limited") break;
  }
  revalidatePath("/admin");
  const left = todo.length - analysed;
  if (!analysed && failure) return { error: AI_FAILURE_TEXT[failure] };
  return { ok: true, message: `วิเคราะห์ ${analysed} การแข่งขัน ได้คำแนะนำ ${suggested} ทักษะ รออนุมัติในหน้าของแต่ละการแข่งขัน${left > 0 ? ` · เหลืออีก ${left} รายการ กดอีกครั้งเพื่อทำต่อ` : ""}` };
}

export async function reanalyzeCompetition(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  const id = str(fd, "competition_id");
  if (!UUID.test(id)) return { error: "ไม่พบการแข่งขัน" };
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const supabase = await createClient();
  const { data: c } = await supabase.from("competitions").select("id,title,organizer,category,description,eligibility_levels,eligibility_note,format,team_size_min,team_size_max").eq("id", id).maybeSingle();
  if (!c) return { error: "ไม่พบการแข่งขัน" };
  const { domains } = await getCatalog();
  const res = await analyzeCompetitionSkills(user.id, c, domains);
  if (!res.ok) return { error: AI_FAILURE_TEXT[res.reason] };
  const n = await storeSkillSuggestions(supabase, id, res.data, res.model);
  revalidatePath(`/admin/competitions/${id}`);
  return n.error ? { error: n.error } : { ok: true, message: n.count ? `AI เสนอทักษะ ${n.count} รายการ รอคุณอนุมัติด้านล่าง` : "AI ไม่พบทักษะเพิ่มเติมที่ต่างจากที่กำหนดไว้แล้ว" };
}

async function applySuggestion(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, id: string, level?: number) {
  const { data: s } = await supabase.from("competition_skill_suggestions").select("*").eq("id", id).eq("status", "pending").maybeSingle();
  if (!s) return "คำแนะนำนี้ถูกตัดสินไปแล้ว";
  const required = level && level >= 1 && level <= 4 ? level : s.required_level;
  let skillId = s.skill_id;
  if (!skillId) {
    // Approved new skill: add it to the catalog first.
    const made = await createCatalogSkill(supabase, { domain_id: s.new_domain_id!, name_th: s.new_name_th!, name_en: s.new_name_en!, description_th: s.new_description_th });
    if ("error" in made) return made.error;
    skillId = made.id;
  }
  const { count } = await supabase.from("competition_requirements").select("skill_id", { count: "exact", head: true }).eq("competition_id", s.competition_id);
  const { data: existing } = await supabase.from("competition_requirements").select("skill_id").eq("competition_id", s.competition_id).eq("skill_id", skillId).maybeSingle();
  if (!existing && (count ?? 0) >= 10) return "กำหนดทักษะได้ไม่เกิน 10 ทักษะต่อการแข่งขัน";
  const { error } = await supabase.from("competition_requirements").upsert({ competition_id: s.competition_id, skill_id: skillId, required_level: required }, { onConflict: "competition_id,skill_id" });
  if (error) return friendlyDbError(error);
  await supabase.from("competition_skill_suggestions").update({ status: "approved", decided_by: userId, decided_at: new Date().toISOString(), skill_id: skillId, required_level: required }).eq("id", id);
  return null;
}

export async function decideSuggestion(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  const id = str(fd, "suggestion_id");
  const decision = str(fd, "decision");
  if (!UUID.test(id)) return { error: "ไม่พบคำแนะนำ" };
  const supabase = await createClient();
  const { data: s } = await supabase.from("competition_skill_suggestions").select("competition_id").eq("id", id).maybeSingle();
  if (!s) return { error: "ไม่พบคำแนะนำ" };
  if (decision === "reject") {
    await supabase.from("competition_skill_suggestions").update({ status: "rejected", decided_by: user.id, decided_at: new Date().toISOString() }).eq("id", id).eq("status", "pending");
  } else {
    const err = await applySuggestion(supabase, user.id, id, Number(str(fd, "required_level")) || undefined);
    if (err) return { error: err };
  }
  revalidatePath(`/admin/competitions/${s.competition_id}`);
  revalidatePath("/competitions", "layout");
  return { ok: true, message: decision === "reject" ? "ไม่ใช้คำแนะนำนี้แล้ว" : "เพิ่มเป็นทักษะที่แนะนำแล้ว" };
}

export async function approveAllSuggestions(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  const cid = str(fd, "competition_id");
  if (!UUID.test(cid)) return { error: "ไม่พบการแข่งขัน" };
  const supabase = await createClient();
  const { data: list } = await supabase.from("competition_skill_suggestions").select("id").eq("competition_id", cid).eq("status", "pending").order("created_at");
  const errors: string[] = [];
  for (const s of list ?? []) { const e = await applySuggestion(supabase, user.id, s.id); if (e) errors.push(e); }
  revalidatePath(`/admin/competitions/${cid}`);
  revalidatePath("/competitions", "layout");
  return errors.length ? { error: `อนุมัติได้ ${(list?.length ?? 0) - errors.length} รายการ ไม่สำเร็จ: ${[...new Set(errors)].join(", ")}` } : { ok: true, message: `อนุมัติ ${list?.length ?? 0} รายการแล้ว` };
}

/* --------------------------------- imports --------------------------------- */

async function importOne(userId: string, url: string, kind: "url" | "search", query: string | null) {
  return importCompetitionPage(await createClient(), userId, url, kind, query, { aiUserId: userId });
}

export async function importFromUrl(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const url = str(fd, "url");
  if (!/^https?:\/\/\S+$/i.test(url)) return { fieldErrors: { url: "ใส่ลิงก์ที่ขึ้นต้นด้วย http:// หรือ https://" } };
  const r = await importOne(user.id, url, "url", null);
  revalidatePath("/admin/import");
  return r.ok ? { ok: true, message: "AI อ่านหน้าเว็บและกรอกข้อมูลแล้ว ตรวจสอบและอนุมัติด้านล่าง" } : { error: r.error };
}

/** Step 1 of a file import (competitions and camps): a one-time upload URL for the admin's browser. */
export async function prepareDocUpload(file: { name: string; size: number; type: string }) {
  const { user } = await requireAdmin();
  return prepareDocUploadFor(user.id, file);
}

export type DocImportInput = { path?: string; name?: string; text?: string; link?: string };


/** Step 2: AI reads the uploaded file (deleted right after) or the pasted text, and the result waits for approval. */
export async function importCompetitionFromDoc(input: DocImportInput): Promise<ActionState> {
  const { user } = await requireAdmin();
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const r = await readDocInput(user.id, input ?? {});
  if (!r.ok) return r.field ? { fieldErrors: { [r.field]: r.error } } : { error: r.error };
  const doc = r.doc;
  const { domains } = await getCatalog();
  const res = await extractCompetition(user.id, doc, domains, (await getOptionLists()).compCategories);
  if (!res.ok) return { error: docFailureText(res.reason) };
  if (!res.data.is_competition) return { error: "AI อ่านแล้วไม่พบประกาศการแข่งขันในเอกสารนี้" };
  const f = res.data.fields;
  const supabase = await createClient();
  const { error } = await supabase.from("competition_imports").insert({
    source_url: f.official_url || doc.url || null, source_kind: doc.source, query: doc.name.slice(0, 300), status: "pending",
    data: f as never, skill_suggestions: res.data.suggestions as never, model: res.model, created_by: user.id,
  });
  if (error) {
    console.error("[import-doc]", error.message);
    return { error: /check|null value/i.test(error.message) ? "ฐานข้อมูลยังไม่รองรับการนำเข้าจากไฟล์ (รัน migration 20261201000020_import_from_document.sql ก่อน)" : friendlyDbError(error) };
  }
  revalidatePath("/admin/import");
  return { ok: true, message: `AI อ่าน${doc.source === "file" ? "ไฟล์" : "ข้อความ"}และกรอกข้อมูลแล้ว ตรวจสอบและอนุมัติด้านล่าง${f.official_url ? "" : " (ไม่พบลิงก์ทางการ ใส่ได้ตอนอนุมัติ หรือเพิ่มลิงก์ฟอร์มสมัครทีหลังในหน้าแก้ไข)"}` };
}

export async function searchAndImport(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const query = str(fd, "query").slice(0, 200);
  if (query.length < 2) return { fieldErrors: { query: "พิมพ์หัวข้อที่ต้องการค้นหา" } };
  const level = (["high_school", "university"].includes(str(fd, "level")) ? str(fd, "level") : "any") as "high_school" | "university" | "any";
  const found = await findNewCompetitionPages(await createClient(), user.id, query, level, 5);
  if (!found.ok) return { error: SEARCH_FAILURE_TEXT[found.reason] ?? AI_FAILURE_TEXT[found.reason] };
  const targets = found.targets;
  if (!targets.length) return { ok: true, message: "ไม่พบการแข่งขันใหม่ที่ยังไม่มีในระบบ ลองเปลี่ยนคำค้น" };
  const results = await Promise.all(targets.map((u) => importOne(user.id, u, "search", query)));
  const ok = results.filter((r) => r.ok).length;
  revalidatePath("/admin/import");
  return { ok: true, message: `พบ ${targets.length} หน้า AI กรอกข้อมูลได้ ${ok} รายการ${ok < targets.length ? ` (อ่านไม่สำเร็จ ${targets.length - ok} รายการ ดูเหตุผลด้านล่าง)` : ""} ทั้งหมดรอคุณตรวจสอบและอนุมัติ` };
}

export async function approveImport(fd: FormData) {
  const { user } = await requireAdmin();
  const id = str(fd, "import_id");
  if (!UUID.test(id)) redirect("/admin/import");
  const supabase = await createClient();
  const { data: imp } = await supabase.from("competition_imports").select("*").eq("id", id).eq("status", "pending").maybeSingle();
  if (!imp) redirect("/admin/import?error=gone");
  const f = imp.data as unknown as ExtractedCompetition["fields"];
  const title = (f.title ?? "").slice(0, 200);
  if (title.length < 3 || !(f.organizer ?? "").trim()) redirect(`/admin/import?error=incomplete`);
  // Imports from a file or pasted text may have no web address; the admin may type it on the approve form,
  // or leave it empty and add a form link on the edit page (the official website is optional).
  const typed = str(fd, "official_url").trim();
  const candidate = /^https?:\/\/\S+$/i.test(typed) ? typed.slice(0, 500) : f.official_url;
  const officialUrl = /^https?:\/\/\S+$/i.test(candidate ?? "") ? candidate : null;
  const { data: c, error } = await supabase.from("competitions").insert({
    title, organizer: f.organizer.slice(0, 200), category: f.category, description: f.description, deadline: f.deadline, starts_on: f.starts_on,
    eligibility_levels: f.eligibility_levels, min_year: f.min_year, max_year: f.min_year && f.max_year && f.max_year < f.min_year ? null : f.max_year,
    eligibility_note: f.eligibility_note, format: f.format, team_size_min: f.team_size_min, team_size_max: f.team_size_max,
    location_type: f.location_type, location: f.location, official_url: officialUrl, poster_url: f.poster_url,
    is_published: false, created_by: user.id,
  }).select("id").single();
  if (error || !c) { console.error("[import-approve]", error?.message); redirect(`/admin/import?error=save`); }
  await storeSkillSuggestions(supabase, c.id, imp.skill_suggestions as unknown as CleanSuggestions, imp.model);
  await supabase.from("competition_imports").update({ status: "approved", competition_id: c.id, decided_by: user.id, decided_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/admin", "layout");
  redirect(`/admin/competitions/${c.id}?imported=1`);
}

export async function rejectImport(fd: FormData) {
  const { user } = await requireAdmin();
  const id = str(fd, "import_id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("competition_imports").update({ status: "rejected", decided_by: user.id, decided_at: new Date().toISOString() }).eq("id", id).in("status", ["pending", "failed"]);
  revalidatePath("/admin/import");
}
