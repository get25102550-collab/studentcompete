"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth";
import { getCatalog } from "@/lib/data/skills";
import { friendlyDbError, type ActionState } from "@/lib/action";
import { str } from "@/lib/validation";
import { AI_FAILURE_TEXT, aiConfigured } from "@/lib/ai/gemini";
import { proposeEntries } from "@/lib/ai/catalog";
import { checkDuplicates, normalizeEntry, type Existing } from "@/lib/catalog/similarity";
import { getOptionLists, isEntryKind, type EntryKind } from "@/lib/catalog/options";
import { createCatalogSkill } from "../ai-store";

type Client = Awaited<ReturnType<typeof createClient>>;
const UUID = /^[0-9a-f-]{36}$/i;

/** Entries already in a list, plus every proposal still pending or already turned down. */
async function existingFor(supabase: Client, kind: EntryKind): Promise<Existing[]> {
  const [{ data: entries }, lists, catalog] = await Promise.all([
    supabase.from("option_entries").select("value,label_en,status").eq("kind", kind).in("status", ["pending", "rejected"]),
    getOptionLists(),
    kind === "skill" ? getCatalog() : null,
  ]);
  const live: Existing[] = kind === "skill"
    ? catalog!.skills.map((s) => ({ label: s.name_th, names: [s.name_th, s.name_en] }))
    : (kind === "career" ? lists.careers : kind === "skill_goal" ? lists.skillGoals : lists.compCategories).map((v) => ({ label: v, names: [v, lists.en[v] ?? ""] }));
  const queued = (entries ?? []).map((e) => ({ label: e.status === "rejected" ? `${e.value} (เคยไม่อนุมัติ)` : `${e.value} (รออนุมัติ)`, names: [e.value, e.label_en ?? ""] }));
  if (kind === "skill") {
    const { data: comp } = await supabase.from("competition_skill_suggestions").select("new_name_th,new_name_en").is("skill_id", null).eq("status", "pending");
    queued.push(...(comp ?? []).map((c) => ({ label: `${c.new_name_th} (รออนุมัติในหน้าการแข่งขัน)`, names: [c.new_name_th ?? "", c.new_name_en ?? ""] })));
  }
  return [...live, ...queued];
}

/** What students and competitions show demand for. Only counts, never who. */
async function signalsFor(kind: EntryKind, known: Set<string>) {
  const supabase = await createClient();
  const { data: comps } = await supabase.from("competitions").select("title,category,description").eq("is_published", true).order("created_at", { ascending: false }).limit(60);
  const competitions = (comps ?? []).map((c) => ({ title: c.title, category: c.category, about: (c.description ?? "").slice(0, 160) }));
  let typed: { value: string; students: number }[] = [];
  if (kind === "skill_goal" || kind === "skill" || kind === "career") {
    try {
      const { data } = await createAdminClient().from("profiles").select("skills_to_develop,interests").limit(3000);
      const counts = new Map<string, number>();
      for (const p of data ?? []) for (const v of [...(p.skills_to_develop ?? []), ...(p.interests ?? [])]) {
        const key = v.trim();
        if (key && !known.has(normalizeEntry(key))) counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      typed = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([value, students]) => ({ value, students }));
    } catch { /* no service key: competitions alone are enough */ }
  }
  return { competitions, typed_by_students_not_in_list: typed };
}

export async function proposeCatalogEntries(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const kind = str(fd, "kind");
  if (!isEntryKind(kind)) return { fieldErrors: { kind: "เลือกรายการ" } };
  const hint = str(fd, "hint").slice(0, 200);
  const supabase = await createClient();

  const existing = await existingFor(supabase, kind);
  const known = new Set(existing.flatMap((e) => e.names).filter(Boolean).map(normalizeEntry));
  const catalog = kind === "skill" ? await getCatalog() : null;
  const res = await proposeEntries(user.id, kind, {
    existing: existing.map((e) => e.label),
    signals: await signalsFor(kind, known),
    hint: hint || undefined,
    domains: catalog?.domains.map((d) => ({ domain_code: d.code, name: d.name_en, name_th: d.name_th })),
  });
  if (!res.ok) return { error: AI_FAILURE_TEXT[res.reason] };

  // Shape and validate what the AI returned.
  const domainByCode = new Map((catalog?.domains ?? []).map((d) => [d.code, d.id]));
  const candidates = res.entries.flatMap((e) => {
    const th = e.name_th.trim(), en = e.name_en.trim();
    const value = kind === "comp_category" ? en : th;
    if (!value) return [];
    const domain_id = kind === "skill" ? domainByCode.get(e.domain_code) : undefined;
    if (kind === "skill" && !domain_id) return [];
    return [{ value, label_en: en, description: kind === "skill" ? e.description_th.trim() || null : null, domain_id: domain_id ?? null, reason: e.reason.trim(), names: [th, en] }];
  });

  // Duplicate check against every existing entry, then within this batch.
  const dup = await checkDuplicates(candidates.map((c) => ({ names: c.names })), existing);
  const seen = new Set<string>();
  let skipped = 0, added = 0, flagged = 0;
  for (const [i, c] of candidates.entries()) {
    const key = normalizeEntry(c.value);
    if (dup[i].exact || seen.has(key)) { skipped++; continue; }
    seen.add(key);
    const { error } = await supabase.from("option_entries").insert({
      kind, value: c.value, label_en: c.label_en, description: c.description, domain_id: c.domain_id, reason: c.reason.slice(0, 600),
      similar_to: dup[i].similarTo, similarity: dup[i].similarTo ? Math.round(dup[i].similarity * 100) / 100 : null,
      model: res.model, created_by: user.id,
    });
    if (error) { if (error.code === "23505") skipped++; else console.error("[catalog]", error.message); continue; }
    added++;
    if (dup[i].similarTo) flagged++;
  }
  revalidatePath("/admin/catalog");
  if (!added) return { ok: true, message: skipped ? `AI เสนอ ${skipped} รายการ แต่ซ้ำกับรายการที่มีอยู่ทั้งหมด จึงไม่ได้เพิ่ม` : "AI ไม่พบรายการที่ควรเพิ่มในตอนนี้" };
  return { ok: true, message: `เพิ่ม ${added} รายการเข้าคิวรออนุมัติ${flagged ? ` (${flagged} รายการคล้ายกับรายการเดิม โปรดตรวจ)` : ""}${skipped ? ` · ตัดรายการซ้ำออก ${skipped} รายการ` : ""}` };
}

export async function decideEntry(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireAdmin();
  const id = str(fd, "entry_id");
  if (!UUID.test(id)) return { error: "ไม่พบรายการ" };
  const supabase = await createClient();
  const { data: e } = await supabase.from("option_entries").select("*").eq("id", id).eq("status", "pending").maybeSingle();
  if (!e) return { error: "รายการนี้ถูกตัดสินไปแล้ว" };
  const decided = { decided_by: user.id, decided_at: new Date().toISOString() };

  if (str(fd, "decision") === "reject") {
    await supabase.from("option_entries").update({ status: "rejected", ...decided }).eq("id", id);
    revalidatePath("/admin/catalog");
    return { ok: true, message: "ไม่อนุมัติแล้ว" };
  }

  // The admin may correct the wording before approving.
  const value = (str(fd, "value") || e.value).slice(0, 120);
  const label_en = (str(fd, "label_en") || e.label_en || "").slice(0, 120) || null;
  // Re-check at approval time: the lists may have changed since the proposal.
  // (A turned-down proposal does not block: the admin is overriding that decision.)
  const self = `${e.value} (รออนุมัติ)`;
  const existing = (await existingFor(supabase, e.kind as EntryKind)).filter((x) => x.label !== self && !x.label.endsWith("(เคยไม่อนุมัติ)"));
  const [again] = await checkDuplicates([{ names: [value, label_en ?? ""] }], existing, { semantic: false });
  if (again.exact) return { error: `ซ้ำกับ “${again.exact}” ที่มีอยู่แล้ว จึงอนุมัติไม่ได้` };

  let skill_id: number | null = null;
  if (e.kind === "skill") {
    const made = await createCatalogSkill(supabase, { domain_id: e.domain_id!, name_th: value, name_en: label_en ?? value, description_th: e.description });
    if ("error" in made) return { error: made.error };
    skill_id = made.id;
  }
  const { error } = await supabase.from("option_entries").update({ status: "approved", value, label_en, skill_id, ...decided }).eq("id", id);
  if (error) return { error: error.code === "23505" ? "มีรายการนี้อยู่แล้ว" : friendlyDbError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: e.kind === "skill" ? "เพิ่มเข้าคลังทักษะแล้ว" : `เพิ่ม “${value}” เข้ารายการแล้ว` };
}
