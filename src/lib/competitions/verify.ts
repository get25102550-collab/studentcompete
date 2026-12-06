import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateStructured, hashInput, type AiDb, type AiFailure } from "@/lib/ai/gemini";
import { fetchPage } from "@/lib/fetch-page";
import { SITE_URL } from "@/lib/env";
import { cleanTracks, trackText, type TrackItem } from "./tracks";
import {
  EMPTY, FIELD_LABEL, VERIFY_VERSION, POSTER_ONLY_FIELDS, VERIFY_FIELDS, fieldStatus, galleryOf, linkSources, overallStatus, storedValues, verifyInputKey,
  type FieldResult, type SourceKind, type SourceLog, type VerifyCompetition, type VerifyFieldKey, type VerifyResult,
} from "./verify-fields";

/*
  Results live in a private Storage bucket as one JSON file, so the check works
  without a database migration. Only the service-role client reads or writes it.
*/
const BUCKET = "competition-checks";
const FILE = "results.json";
/** An admin confirmed the data is right: the AI does not check it again until the approval is removed. */
export type Approval = { at: string; by: string };
type Store = { version: 1; updated_at: string; items: Record<string, VerifyResult>; approvals: Record<string, Approval> };

async function loadStore(db: SupabaseClient): Promise<Store> {
  const empty: Store = { version: 1, updated_at: "", items: {}, approvals: {} };
  const { data, error } = await db.storage.from(BUCKET).download(FILE);
  if (error || !data) return empty;
  try {
    const parsed = JSON.parse(await data.text()) as Partial<Store>;
    return {
      ...empty,
      items: parsed?.items && typeof parsed.items === "object" ? parsed.items : {},
      approvals: parsed?.approvals && typeof parsed.approvals === "object" ? parsed.approvals : {},
    };
  } catch {
    return empty;
  }
}

/** Reads the store again just before writing, so changes saved by another run in between are kept. */
async function updateStore(db: SupabaseClient, change: (s: Store) => void) {
  const { error: bucketErr } = await db.storage.getBucket(BUCKET);
  if (bucketErr) {
    const { error } = await db.storage.createBucket(BUCKET, { public: false });
    if (error && !/exist/i.test(error.message)) throw new Error(`create bucket: ${error.message}`);
  }
  const store = await loadStore(db);
  change(store);
  store.updated_at = new Date().toISOString();
  const { error } = await db.storage.from(BUCKET).upload(FILE, new Blob([JSON.stringify(store)], { type: "application/json" }), { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(`save results: ${error.message}`);
}

export async function loadResults(db: SupabaseClient): Promise<Record<string, VerifyResult>> {
  return (await loadStore(db)).items;
}
export async function loadVerifyState(db: SupabaseClient) {
  const s = await loadStore(db);
  return { results: s.items, approvals: s.approvals };
}

export const saveResult = (db: SupabaseClient, result: VerifyResult) => updateStore(db, (s) => { s.items[result.id] = result; });

export const setApproval = (db: SupabaseClient, id: string, approval: Approval | null) =>
  updateStore(db, (s) => { if (approval) s.approvals[id] = approval; else delete s.approvals[id]; });

/** Removes results and approvals of competitions that were deleted. */
export async function pruneResults(db: SupabaseClient, keepIds: Set<string>) {
  const s = await loadStore(db);
  if (![...Object.keys(s.items), ...Object.keys(s.approvals)].some((id) => !keepIds.has(id))) return;
  await updateStore(db, (st) => {
    for (const id of Object.keys(st.items)) if (!keepIds.has(id)) delete st.items[id];
    for (const id of Object.keys(st.approvals)) if (!keepIds.has(id)) delete st.approvals[id];
  });
}

/* ------------------------------------------------------------------------- */

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const MAX_IMAGE_BYTES = 9 * 1024 * 1024;

async function fetchImage(raw: string): Promise<{ ok: true; mimeType: string; data: string } | { ok: false; error: string }> {
  let url: URL;
  try { url = new URL(raw.trim(), SITE_URL); } catch { return { ok: false, error: "ลิงก์รูปไม่ถูกต้อง" }; }
  if (!/^https?:$/.test(url.protocol)) return { ok: false, error: "ลิงก์รูปไม่ถูกต้อง" };
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "Mozilla/5.0 (compatible; StudentCompeteBot/1.0)" } });
    if (!res.ok) return { ok: false, error: `เปิดรูปไม่ได้ (${res.status})` };
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!IMAGE_TYPES.includes(type)) return { ok: false, error: "ไฟล์นี้ไม่ใช่รูปที่อ่านได้" };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > MAX_IMAGE_BYTES) return { ok: false, error: "รูปใหญ่เกินไป" };
    return { ok: true, mimeType: type, data: buf.toString("base64") };
  } catch (e) {
    return { ok: false, error: (e as Error).name === "TimeoutError" ? "โหลดรูปช้าเกินไป" : "โหลดรูปไม่สำเร็จ" };
  }
}

const verdictSchema = (keys: VerifyFieldKey[]) => z.object({
  results: z.array(z.object({
    field: z.enum(keys as [VerifyFieldKey, ...VerifyFieldKey[]]),
    status: z.enum(["match", "mismatch", "not_found"]),
    found: z.string().max(400),
    note: z.string().max(300),
  })).max(keys.length * 2),
  tracks_found: z.array(z.object({
    name: z.string().max(120), deadline: z.string().max(10), starts_on: z.string().max(10), ends_on: z.string().max(10), note: z.string().max(300),
  })).max(10),
});

const INSTRUCTION = (kind: "image" | "page") => `คุณตรวจความถูกต้องของข้อมูลการแข่งขันที่แอดมินบันทึกไว้ (INPUT.stored) เทียบกับ${kind === "image" ? "รูปโปสเตอร์ที่แนบมา (อ่านข้อความทั้งหมดบนรูป)" : "ข้อความจากหน้าเว็บใน INPUT.page"}
ตอบทุก field ใน INPUT.fields ทีละรายการ:
- status "match": แหล่งข้อมูลระบุข้อมูลนี้ และตรงกับ stored ในสาระสำคัญ (ถือว่าตรงถ้าต่างแค่การสะกด ภาษาไทย/อังกฤษ ตัวย่อ หรือรูปแบบวันที่)
- status "mismatch": แหล่งข้อมูลระบุข้อมูลนี้ชัดเจน แต่ต่างจาก stored (เช่น วันที่คนละวัน ค่าสมัครคนละจำนวน ระดับชั้นไม่ตรง จำนวนคนต่อทีมไม่ตรง) หรือ stored เป็น "${EMPTY}" แต่แหล่งข้อมูลมีข้อมูลนี้
- status "not_found": แหล่งข้อมูลไม่ได้ระบุข้อมูลนี้ หรืออ่านไม่ออก ห้ามเดา
- found: ค่าที่อ่านได้จากแหล่งข้อมูลตามจริง สั้น ๆ (ถ้า not_found ให้ใส่ "")
- note: ถ้า mismatch ให้บอกสั้น ๆ ว่าต่างกันตรงไหน นอกนั้นใส่ ""
หลักการ:
- วันที่ใน stored เป็น ค.ศ. รูปแบบ YYYY-MM-DD แหล่งข้อมูลอาจใช้ พ.ศ. (ลบ 543 เพื่อเทียบ) หรือเขียนเป็นภาษาไทย/อังกฤษ
- deadline คือวันปิดรับสมัคร ถ้ามีหลายรอบให้ใช้วันปิดรับสมัครรอบแรกหรือรอบหลัก starts_on คือวันเริ่มแข่ง/วันแข่งรอบแรก
- eligibility ถ้าแหล่งข้อมูลระบุกว้างกว่าหรือแคบกว่า stored อย่างมีนัยสำคัญ ให้ถือว่า mismatch
- fees: "ฟรี"/"ไม่มีค่าใช้จ่าย" เท่ากับ 0 บาท
- tracks: ประเภท/หัวข้อ/รุ่น/ระดับการแข่งขันที่แยกกันในงานเดียว และวันของแต่ละแบบ เทียบกับ stored ถ้า stored เป็น "${EMPTY}" และแหล่งข้อมูลมีตั้งแต่ 2 ประเภทขึ้นไปให้ตอบ mismatch
- tracks_found: ถ้าแหล่งข้อมูลแบ่งการแข่งขันเป็นตั้งแต่ 2 ประเภทขึ้นไป หรือหลายหัวข้อ (เช่น ระดับ ม.ต้น/ม.ปลาย ประเภทเดี่ยว/ทีม หัวข้อการแข่งขันที่สมัครแยกกัน หรือหลายรายการแข่งในงานเดียว) ให้ใส่ทุกประเภทตามลำดับในแหล่งข้อมูล: name ชื่อประเภท, deadline วันปิดรับสมัครของประเภทนั้น, starts_on วันแข่งวันแรก, ends_on วันแข่งวันสุดท้าย (YYYY-MM-DD ค.ศ. ถ้าไม่ระบุใส่ ""), note รายละเอียดสั้น ๆ เช่น ระดับชั้น จำนวนคนต่อทีม ถ้ามีประเภทเดียวหรือไม่ได้แบ่งให้ใส่ []
- links: เทียบเฉพาะลิงก์หรือชื่อเว็บไซต์ที่เขียนเป็นตัวอักษรบนโปสเตอร์ (ไม่ต้องอ่าน QR code) ถ้าไม่มีให้ not_found
- ใช้เฉพาะข้อมูลที่เห็นในแหล่งข้อมูลนี้ ห้ามใช้ความรู้อื่น`;

type Verdict = { field: VerifyFieldKey; status: "match" | "mismatch" | "not_found"; found: string; note: string };
type FoundTrack = { name: string; deadline: string; starts_on: string; ends_on: string; note: string };
type AiOpts = { userId: string; db: AiDb; rateLimit: number };

async function askSource(ai: AiOpts, stored: Record<VerifyFieldKey, string>, keys: VerifyFieldKey[], src: { images?: { mimeType: string; data: string }[]; page?: { url: string; title: string; text: string } }):
  Promise<{ ok: true; verdicts: Verdict[]; tracks: FoundTrack[]; model: string } | { ok: false; reason: AiFailure }> {
  const input = {
    fields: keys.map((k) => ({ field: k, meaning: FIELD_LABEL[k] })),
    stored: Object.fromEntries(keys.map((k) => [k, stored[k]])),
    ...(src.page ? { page: { url: src.page.url, title: src.page.title, text: src.page.text.slice(0, 20_000) } } : {}),
  };
  const res = await generateStructured({
    userId: ai.userId, db: ai.db, rateLimit: ai.rateLimit, feature: "competition_verify",
    instruction: INSTRUCTION(src.images ? "image" : "page"), input, schema: verdictSchema(keys),
    system: "คุณเป็นผู้ตรวจสอบข้อมูลที่ละเอียดและซื่อตรง ตอบตามสิ่งที่เห็นในแหล่งข้อมูลเท่านั้น", thaiStyle: false,
    temperature: 0, maxOutputTokens: 2048, timeoutMs: src.images ? 60_000 : 40_000, looseSchema: true,
    files: src.images,
  });
  if (!res.ok) return res;
  return { ok: true, verdicts: res.data.results, tracks: res.data.tracks_found, model: res.model };
}

/**
 * Checks one competition: poster (with gallery images) first, then the official
 * website, then each extra link, asking each source only for the fields still
 * unconfirmed. Never throws; failures are recorded in the result.
 */
export async function verifyCompetition(c: VerifyCompetition, ai: AiOpts): Promise<VerifyResult> {
  const storedTracks = cleanTracks(c.tracks);
  let foundTracks: { items: TrackItem[]; kind: SourceKind; url: string } | null = null;
  const noteTracks = (raw: FoundTrack[], kind: SourceKind, url: string) => {
    const items = cleanTracks(raw);
    if (!foundTracks && items.length >= 2) foundTracks = { items, kind, url };
  };
  const stored = storedValues(c);
  const fields = new Map<VerifyFieldKey, FieldResult>(VERIFY_FIELDS.map((f) => [f.key, {
    key: f.key, stored: stored[f.key], status: "not_found", found: "", note: "", source: null, source_url: null,
  }]));
  const sources: SourceLog[] = [];
  let model: string | null = null;
  let error: string | undefined;
  const open = () => [...fields.values()].filter((f) => f.status === "not_found").map((f) => f.key);

  const apply = (verdicts: Verdict[], kind: SourceKind, url: string, allowed: VerifyFieldKey[]) => {
    let n = 0;
    for (const v of verdicts) {
      const f = fields.get(v.field);
      if (!f || !allowed.includes(v.field) || f.status !== "not_found") continue;
      const status = fieldStatus(f.stored, v.status, v.found);
      if (status === "not_found") continue;
      fields.set(v.field, { ...f, status, found: v.found.trim(), note: v.note.trim(), source: kind, source_url: url });
      n++;
    }
    return n;
  };
  const stopOn = (reason: AiFailure) => { error = reason === "rate_limited" ? "ใช้ AI ครบโควตาแล้ว ลองใหม่ภายหลัง" : reason === "not_configured" ? "ยังไม่ได้ตั้งค่า AI" : "AI อ่านแหล่งข้อมูลไม่สำเร็จ"; };

  // 1) Poster + gallery images (at most 3 images in one call).
  const imageUrls = [c.poster_url, ...galleryOf(c)].filter((u): u is string => !!u?.trim()).slice(0, 3);
  if (imageUrls.length) {
    const images: { mimeType: string; data: string }[] = [];
    let total = 0;
    for (const [i, u] of imageUrls.entries()) {
      const img = await fetchImage(u);
      const kind: SourceKind = i === 0 && u === c.poster_url ? "poster" : "gallery";
      if (!img.ok) { sources.push({ kind, url: u, label: kind === "poster" ? "โปสเตอร์" : "รูปเพิ่มเติม", ok: false, error: img.error, fields_checked: 0 }); continue; }
      if (total + img.data.length > 14_000_000) break;
      total += img.data.length;
      images.push({ mimeType: img.mimeType, data: img.data });
      sources.push({ kind, url: u, label: kind === "poster" ? "โปสเตอร์" : "รูปเพิ่มเติม", ok: true, fields_checked: 0 });
    }
    if (images.length) {
      const keys = open();
      const res = await askSource(ai, stored, keys, { images });
      const imgLogs = sources.filter((s) => s.ok && (s.kind === "poster" || s.kind === "gallery"));
      if (res.ok) {
        model = res.model;
        const firstImage = imgLogs[0];
        const n = apply(res.verdicts, firstImage?.kind ?? "poster", firstImage?.url ?? imageUrls[0], keys);
        noteTracks(res.tracks, firstImage?.kind ?? "poster", firstImage?.url ?? imageUrls[0]);
        if (firstImage) firstImage.fields_checked = n;
      } else {
        for (const s of imgLogs) { s.ok = false; s.error = "AI อ่านรูปไม่สำเร็จ"; }
        stopOn(res.reason);
        if (res.reason === "rate_limited" || res.reason === "not_configured") return finish();
      }
    }
  }

  // 2) Attached links in order, only for fields the poster did not show.
  for (const link of linkSources(c)) {
    const keys = open().filter((k) => !POSTER_ONLY_FIELDS.includes(k));
    if (!keys.length) break;
    const page = await fetchPage(link.url);
    if (!page.ok) { sources.push({ ...link, ok: false, error: page.error, fields_checked: 0 }); continue; }
    const res = await askSource(ai, stored, keys, { page });
    if (!res.ok) {
      sources.push({ ...link, ok: false, error: "AI อ่านหน้าเว็บไม่สำเร็จ", fields_checked: 0 });
      stopOn(res.reason);
      if (res.reason === "rate_limited" || res.reason === "not_configured") break;
      continue;
    }
    model ??= res.model;
    noteTracks(res.tracks, link.kind, link.url);
    sources.push({ ...link, ok: true, fields_checked: apply(res.verdicts, link.kind, link.url, keys) });
  }
  // 3) No tracks stored but the sources list several: the AI fills them in.
  let tracksFilled: VerifyResult["tracks_filled"];
  const found = foundTracks as { items: TrackItem[]; kind: SourceKind; url: string } | null;
  if (!storedTracks.length && found) {
    const { error: saveErr } = await (ai.db as unknown as SupabaseClient).from("competitions").update({ tracks: found.items }).eq("id", c.id);
    const f = fields.get("tracks")!;
    if (!saveErr) {
      c = { ...c, tracks: found.items };
      tracksFilled = { count: found.items.length, source: found.kind, source_url: found.url };
      fields.set("tracks", { ...f, stored: found.items.map(trackText).join("; "), status: "filled", found: found.items.map(trackText).join("; "), note: "", source: found.kind, source_url: found.url });
    } else {
      tracksFilled = { error: /tracks/.test(saveErr.message) ? "ยังบันทึกประเภทการแข่งขันไม่ได้ ต้องรัน migration 0039 ก่อน" : "บันทึกประเภทการแข่งขันไม่สำเร็จ" };
      if (f.status === "not_found") fields.set("tracks", { ...f, status: "missing", found: found.items.map(trackText).join("; "), source: found.kind, source_url: found.url });
    }
  }
  return finish();

  function finish(): VerifyResult {
    const list = [...fields.values()];
    if (!imageUrls.length && !linkSources(c).length) error ??= "ไม่มีโปสเตอร์หรือลิงก์ให้ตรวจ";
    return {
      id: c.id, title: c.title, checked_at: new Date().toISOString(), data_hash: hashInput(verifyInputKey(c)), version: VERIFY_VERSION,
      ...(tracksFilled ? { tracks_filled: tracksFilled } : {}),
      status: overallStatus(list, error), fields: list, sources, model, ...(error ? { error } : {}),
    };
  }
}

/* ------------------------------------------------------------------------- */

const RECHECK_DAYS = 30;

/** Competitions that need a check: never checked, edited since, last check failed, or older than 30 days. */
export function needsCheck(c: VerifyCompetition, prev: VerifyResult | undefined, now = Date.now()) {
  if (!prev) return true;
  if ((prev.version ?? 1) !== VERIFY_VERSION || prev.data_hash !== hashInput(verifyInputKey(c))) return true;
  if (prev.status === "error") return now - Date.parse(prev.checked_at) > 6 * 3600_000;
  return now - Date.parse(prev.checked_at) > RECHECK_DAYS * 86400_000;
}

export async function listCompetitionsForCheck(db: SupabaseClient): Promise<VerifyCompetition[]> {
  const { data, error } = await db.from("competitions").select("*").order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(`competitions: ${error.message}`);
  return ((data ?? []) as VerifyCompetition[]).filter((c) => !c.is_sample);
}

export type BatchSummary = { checked: { id: string; title: string; status: VerifyResult["status"] }[]; left: number; total: number; approved: number; stopped?: string };

/**
 * Checks up to `max` competitions (the given ids, or those that need a check),
 * saving each result as soon as it is ready, and stops before the time budget runs out.
 */
export async function runVerificationBatch(db: SupabaseClient, ai: AiOpts, opts: { ids?: string[]; max: number; budgetMs: number }): Promise<BatchSummary> {
  const started = Date.now();
  const all = await listCompetitionsForCheck(db);
  const { results: prev, approvals } = await loadVerifyState(db);
  await pruneResults(db, new Set(all.map((c) => c.id))).catch(() => undefined);
  // Approved competitions are never checked again, not even when asked by id.
  const todo = all.filter((c) => !approvals[c.id] && (opts.ids ? opts.ids.includes(c.id) : needsCheck(c, prev[c.id])));
  const checked: BatchSummary["checked"] = [];
  let stopped: string | undefined;
  for (const c of todo.slice(0, opts.max)) {
    if (Date.now() - started > opts.budgetMs) { stopped = "time"; break; }
    const r = await verifyCompetition(c, ai);
    if (r.status === "error" && /โควตา|ตั้งค่า AI/.test(r.error ?? "")) { stopped = r.error; break; }
    await saveResult(db, r);
    checked.push({ id: c.id, title: c.title, status: r.status });
  }
  return { checked, left: Math.max(0, todo.length - checked.length), total: all.length, approved: Object.keys(approvals).length, stopped };
}
