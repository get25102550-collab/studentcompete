"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth";
import { fieldErrorsFrom, friendlyDbError, isMissingColumn, type ActionState } from "@/lib/action";
import { bool, competitionSchema, list, reviewSchema, str } from "@/lib/validation";
import { aiConfigured, embed, toPgVector } from "@/lib/ai/gemini";
import { levelName } from "@/lib/domain/levels";
import { getCatalog } from "@/lib/data/skills";
import { analyzeCompetitionSkills } from "@/lib/ai/competitions";
import { storeSkillSuggestions } from "./ai-store";
import { extraLinksFromForm, extraLinksSchema } from "@/lib/competitions/extra-links";
import { saveCompetitionLinks } from "@/lib/data/competition-links";
import { feeItemsFromForm, feeItemsSchema } from "@/lib/competitions/fees";
import { saveCompetitionFees } from "@/lib/data/competition-fees";
import { tracksFromForm, tracksSchema } from "@/lib/competitions/tracks";
import { saveCompetitionTracks } from "@/lib/data/competition-tracks";
import { deriveDates, scheduleFromJson, scheduleSchema } from "@/lib/competitions/schedule";
import { saveCompetitionSchedule } from "@/lib/data/competition-schedule";
import { checkEnglish, englishFromForm, saveEnglishContent } from "@/lib/data/english-content";

const nOrNull = (v: string) => (v === "" ? null : v);

export async function saveCompetition(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  const id = str(fd, "id");
  // Extra links (Google Form, Facebook, LINE…): checked first, saved after the competition row.
  const links = extraLinksSchema.safeParse(extraLinksFromForm(fd));
  if (!links.success) return { fieldErrors: { extra_links: links.error.issues[0]?.message ?? "ตรวจสอบลิงก์เพิ่มเติมอีกครั้ง" } };
  // Application fees as sub-items (per person, per team, early bird…): checked first, saved after the competition row.
  const fees = feeItemsSchema.safeParse(feeItemsFromForm(fd));
  if (!fees.success) return { fieldErrors: { fee_items: fees.error.issues[0]?.message ?? "ตรวจสอบค่าใช้จ่ายในการสมัครอีกครั้ง" } };
  // Categories/tracks with their own dates, saved after the competition row like the fees.
  // Schedule with admin-written headings; deadline / starts_on come from its "ปิดรับสมัคร" and "แข่ง/เริ่ม" rows.
  const schedule = scheduleSchema.safeParse(scheduleFromJson(fd.get("schedule")));
  if (!schedule.success) return { fieldErrors: { schedule: schedule.error.issues[0]?.message ?? "ตรวจสอบกำหนดการอีกครั้ง" } };
  const derived = fd.has("schedule") ? deriveDates(schedule.data) : { deadline: str(fd, "deadline") || null, starts_on: str(fd, "starts_on") || null };
  const tracks = tracksSchema.safeParse(tracksFromForm(fd));
  if (!tracks.success) return { fieldErrors: { tracks: tracks.error.issues[0]?.message ?? "ตรวจสอบประเภทการแข่งขันอีกครั้ง" } };
  const english = englishFromForm(fd);
  const englishErrors = checkEnglish(english);
  if (englishErrors) return { fieldErrors: englishErrors };
  const requirements = [...fd.entries()]
    .filter(([k, v]) => k.startsWith("req_") && String(v) !== "" && String(v) !== "0")
    .map(([k, v]) => ({ skill_id: Number(k.slice(4)), required_level: Number(v) }));
  const parsed = competitionSchema.safeParse({
    title: str(fd, "title"), organizer: str(fd, "organizer"), category: str(fd, "category"), description: str(fd, "description"),
    deadline: derived.deadline ?? "", starts_on: derived.starts_on ?? "", eligibility_levels: list(fd, "eligibility_levels"),
    min_year: nOrNull(str(fd, "min_year")), max_year: nOrNull(str(fd, "max_year")), eligibility_note: str(fd, "eligibility_note"),
    format: str(fd, "format"), team_size_min: nOrNull(str(fd, "team_size_min")), team_size_max: nOrNull(str(fd, "team_size_max")),
    location_type: str(fd, "location_type"), location: str(fd, "location"), official_url: str(fd, "official_url"), poster_url: str(fd, "poster_url"),
    gallery_urls: [...new Set(list(fd, "gallery_urls").map((u) => u.trim()).filter(Boolean))],
    is_published: bool(fd, "is_published"), source_checked_at: str(fd, "source_checked_at"), requirements,
  });
  if (!parsed.success) {
    // A bad link in the gallery list shows under the gallery field, not on a numbered sub-key.
    const fe = fieldErrorsFrom(parsed.error);
    for (const k of Object.keys(fe)) if (k.startsWith("gallery_urls.")) { fe.gallery_urls ??= fe[k]; delete fe[k]; }
    return { fieldErrors: fe };
  }
  const { requirements: reqs, ...row } = parsed.data;
  // The official website is optional (some competitions only have a Google Form), but students need somewhere to apply.
  if (!row.official_url && !links.data.length) return { fieldErrors: { official_url: "ใส่เว็บไซต์ทางการ หรือเพิ่มลิงก์อื่นอย่างน้อย 1 ลิงก์ เช่น Google Form สมัครแข่งขัน" } };
  if (row.is_published && !row.source_checked_at) return { fieldErrors: { source_checked_at: "ระบุวันที่ตรวจสอบข้อมูลกับแหล่งทางการก่อนเผยแพร่" } };
  const supabase = await createClient();
  const values = { ...row, min_year: row.min_year ?? null, max_year: row.max_year ?? null, team_size_min: row.team_size_min ?? null, team_size_max: row.team_size_max ?? null,
    description: row.description ?? null, deadline: row.deadline ?? null, starts_on: row.starts_on ?? null, eligibility_note: row.eligibility_note ?? null,
    location: row.location ?? null, official_url: row.official_url ?? null, poster_url: row.poster_url ?? null, source_checked_at: row.source_checked_at ?? null };
  let cid = id;
  let contentChanged = !id;
  // Before migration 20261204000026 the gallery column doesn't exist: save everything else.
  const { gallery_urls, ...noGallery } = values;
  let galleryNote = "";
  if (id) {
    const { data: before } = await supabase.from("competitions").select("title,organizer,category,description").eq("id", id).maybeSingle();
    contentChanged = !before || before.title !== values.title || before.organizer !== values.organizer || before.category !== values.category || (before.description ?? null) !== values.description;
    let { error } = await supabase.from("competitions").update(values).eq("id", id);
    if (isMissingColumn(error, "gallery_urls")) {
      ({ error } = await supabase.from("competitions").update(noGallery).eq("id", id));
      if (gallery_urls.length) galleryNote = " (ยังบันทึกภาพเพิ่มเติมไม่ได้ ต้องรัน migration ภาพเพิ่มเติมในฐานข้อมูลก่อน)";
    }
    if (error) return { error: friendlyDbError(error) };
  } else {
    let { data, error } = await supabase.from("competitions").insert({ ...values, created_by: user.id }).select("id").single();
    if (isMissingColumn(error, "gallery_urls")) {
      ({ data, error } = await supabase.from("competitions").insert({ ...noGallery, created_by: user.id }).select("id").single());
    }
    if (error || !data) return { error: friendlyDbError(error) };
    cid = data.id;
  }
  await supabase.from("competition_requirements").delete().eq("competition_id", cid);
  if (reqs.length) {
    const { error } = await supabase.from("competition_requirements").insert(reqs.map((r) => ({ ...r, competition_id: cid })));
    if (error) return { error: friendlyDbError(error) };
  }
  // An approved AI skill the admin has now removed from the form counts as no longer wanted
  // (the daily job restores approved skills that are missing from the requirements).
  if (id) {
    const kept = reqs.map((r) => r.skill_id);
    let q = supabase.from("competition_skill_suggestions").update({ status: "rejected", decided_by: user.id, decided_at: new Date().toISOString() })
      .eq("competition_id", cid).eq("status", "approved");
    if (kept.length) q = q.not("skill_id", "in", `(${kept.join(",")})`);
    await q;
  }
  let note = "";
  note += await saveCompetitionLinks(supabase, cid, links.data);
  note += await saveCompetitionFees(supabase, cid, fees.data);
  note += await saveCompetitionTracks(supabase, cid, tracks.data);
  if (fd.has("schedule")) note += await saveCompetitionSchedule(supabase, cid, schedule.data);
  note += await saveEnglishContent(supabase, "competitions", cid, english);
  if (aiConfigured()) {
    const v = await embed(`${row.title}\n${row.category}\n${row.organizer}\n${row.description ?? ""}`);
    if (v) await supabase.from("competitions").update({ embedding: toPgVector(v) }).eq("id", cid);
    else note = " (สร้าง embedding ไม่สำเร็จ การค้นหาเชิงความหมายจะใช้ไม่ได้กับรายการนี้จนกว่าจะบันทึกใหม่)";
    // AI reads the competition and proposes recommended skills; an admin approves them on the edit page.
    if (contentChanged) {
      const { domains } = await getCatalog();
      const a = await analyzeCompetitionSkills(user.id, values, domains);
      if (a.ok) {
        const st = await storeSkillSuggestions(supabase, cid, a.data, a.model);
        if (st.count) note += ` · AI เสนอทักษะที่แนะนำ ${st.count} รายการ รออนุมัติด้านล่าง`;
      } else note += " · AI วิเคราะห์ทักษะไม่สำเร็จ กดวิเคราะห์ใหม่ได้ด้านล่าง";
    }
  }
  revalidatePath("/competitions", "layout");
  revalidatePath("/admin", "layout");
  if (!id) redirect(`/admin/competitions/${cid}?saved=1`);
  return { ok: true, message: `บันทึกแล้ว${note}${galleryNote}` };
}

export async function deleteCompetition(fd: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("competitions").delete().eq("id", str(fd, "id"));
  revalidatePath("/competitions", "layout");
  redirect("/admin?deleted=1");
}

export async function reviewSubmission(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  const parsed = reviewSchema.safeParse({ submission_id: str(fd, "submission_id"), decision: str(fd, "decision"), reviewed_level: nOrNull(str(fd, "reviewed_level")) ?? undefined, reviewer_notes: str(fd, "reviewer_notes") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const d = parsed.data;
  if (d.decision === "reviewed" && !d.reviewed_level) return { fieldErrors: { reviewed_level: "เลือกระดับตามเกณฑ์" } };
  // Results and reviews are written with the service role after the admin check above.
  const admin = createAdminClient();
  const { data: sub } = await admin.from("practical_submissions").select("id,user_id,assessment_id,rubric_version_id,status,assessments(skill_id,title)").eq("id", d.submission_id).maybeSingle();
  if (!sub) return { error: "ไม่พบงานที่ส่ง" };
  if (sub.status !== "submitted") return { error: "งานนี้ถูกตรวจไปแล้ว" };
  if (sub.user_id === user.id) return { error: "ตรวจงานของตัวเองไม่ได้" };
  const now = new Date().toISOString();
  const { error } = await admin.from("practical_submissions").update({ status: d.decision, reviewer_id: user.id, reviewed_level: d.decision === "reviewed" ? d.reviewed_level! : null, reviewer_notes: d.reviewer_notes, reviewed_at: now }).eq("id", sub.id).eq("status", "submitted");
  if (error) return { error: friendlyDbError(error) };
  const skillId = sub.assessments?.skill_id;
  if (d.decision === "reviewed" && skillId) {
    const { error: e2 } = await admin.from("assessment_results").insert({
      user_id: sub.user_id, skill_id: skillId, rubric_version_id: sub.rubric_version_id, method: "practical_review", status: "assessed", level: d.reviewed_level!,
      rationale: `ผู้ประเมินตรวจงานปฏิบัติจริง "${sub.assessments?.title}" ตามเกณฑ์ และให้ระดับ${levelName(d.reviewed_level as 1)}: ${d.reviewer_notes}`.slice(0, 2000),
    });
    if (e2) return { error: friendlyDbError(e2) };
  }
  await admin.from("notifications").insert({
    user_id: sub.user_id, kind: "practical_review",
    title: d.decision === "reviewed" ? "งานปฏิบัติจริงได้รับการประเมินแล้ว" : "งานปฏิบัติจริงถูกส่งกลับให้แก้ไข",
    body: d.decision === "reviewed" ? `${sub.assessments?.title}: ระดับ${levelName(d.reviewed_level as 1)}` : `${sub.assessments?.title}: ${d.reviewer_notes.slice(0, 160)}`,
    link: skillId ? `/skills/${skillId}` : "/assessments",
  });
  revalidatePath("/admin/reviews");
  return { ok: true, message: d.decision === "reviewed" ? "บันทึกผลประเมินแล้ว" : "ส่งกลับให้แก้ไขแล้ว" };
}
