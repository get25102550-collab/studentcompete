"use client";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Link2, X } from "lucide-react";
import { Field, FieldMessage, TextInput } from "@/components/ui/forms";
import { Button } from "@/components/ui/core";
import { createClient } from "@/lib/supabase/client";
import { GALLERY_MAX, POSTER_BUCKET, checkPosterFile } from "@/lib/posters";
import { createPosterUpload } from "@/app/(app)/admin/poster-actions";

/**
 * Extra images for a competition (past events, prizes, schedule…). Several files can be
 * picked at once; each goes straight to the public posters bucket like the poster does.
 * The list is sent with the form as repeated `gallery_urls` fields, in display order.
 */
export function GalleryField({ defaultValue }: { defaultValue?: string[] | null }) {
  const [urls, setUrls] = useState<string[]>(defaultValue ?? []);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [link, setLink] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const room = GALLERY_MAX - urls.length;

  async function uploadOne(file: File): Promise<string | null> {
    const bad = checkPosterFile(file);
    if (bad) { setError(bad); return null; }
    const r = await createPosterUpload(file.type, file.size);
    if (!r.ok) { setError(r.error); return null; }
    const { error: upErr } = await createClient().storage.from(POSTER_BUCKET).uploadToSignedUrl(r.path, r.token, file, { contentType: file.type });
    if (upErr) { setError("อัปโหลดไม่สำเร็จ กรุณาลองใหม่"); return null; }
    return r.publicUrl;
  }

  async function upload(files: File[]) {
    setError(null);
    setDone(false);
    if (files.length > room) setError(`เพิ่มรูปได้ไม่เกิน ${GALLERY_MAX} รูป`);
    const picked = files.slice(0, Math.max(0, room));
    if (!picked.length) return;
    setBusy(picked.length);
    try {
      for (const f of picked) {
        const u = await uploadOne(f).catch(() => { setError("อัปโหลดไม่สำเร็จ กรุณาลองใหม่"); return null; });
        if (u) { setUrls((xs) => [...xs, u]); setDone(true); }
        setBusy((n) => n - 1);
      }
    } finally {
      setBusy(0);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function addLink() {
    const v = link.trim();
    if (!v) return;
    if (!/^https:\/\/[^\s]+$/i.test(v)) return setError("ลิงก์รูปต้องเป็น https://");
    if (room <= 0) return setError(`เพิ่มรูปได้ไม่เกิน ${GALLERY_MAX} รูป`);
    setError(null);
    if (!urls.includes(v)) setUrls((xs) => [...xs, v]);
    setLink("");
    setDone(true);
  }

  function move(i: number, d: -1 | 1) {
    setUrls((xs) => {
      const j = i + d;
      if (j < 0 || j >= xs.length) return xs;
      const next = [...xs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    setDone(true);
  }

  return (
    <Field label="ภาพเพิ่มเติม" name="gallery_urls" optional hint={`รูปอื่นที่เกี่ยวกับงานแข่ง เช่น บรรยากาศปีก่อน รางวัล กำหนดการ เลือกได้หลายรูปพร้อมกัน ไม่เกิน ${GALLERY_MAX} รูป (JPG, PNG, WebP รูปละไม่เกิน 10 MB)`}>
      <div className="stack-sm">
        {urls.map((u) => <input key={u} type="hidden" name="gallery_urls" value={u} />)}
        {urls.length > 0 && (
          <ul className="list-reset gallery-edit">
            {urls.map((u, i) => (
              <li key={u} className="gallery-edit__item">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt={`ภาพเพิ่มเติม ${i + 1}`} loading="lazy" />
                <div className="gallery-edit__tools">
                  <button type="button" aria-label="เลื่อนไปก่อนหน้า" disabled={i === 0} onClick={() => move(i, -1)}><ArrowLeft size={14} aria-hidden /></button>
                  <button type="button" aria-label="เลื่อนไปถัดไป" disabled={i === urls.length - 1} onClick={() => move(i, 1)}><ArrowRight size={14} aria-hidden /></button>
                  <button type="button" aria-label="ลบรูปนี้" onClick={() => { setUrls((xs) => xs.filter((x) => x !== u)); setDone(true); }}><X size={14} aria-hidden /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
            onChange={(e) => { const fs = Array.from(e.target.files ?? []); if (fs.length) void upload(fs); }} />
          <Button type="button" variant="outline" size="sm" icon={ImagePlus} loading={busy > 0} disabled={busy > 0 || room <= 0} onClick={() => fileRef.current?.click()}>
            {busy > 0 ? `กำลังอัปโหลด เหลือ ${busy} รูป` : "เพิ่มรูปจากเครื่อง"}
          </Button>
          <span className="sc-body-sm sc-muted">{`${urls.length}/${GALLERY_MAX} รูป`}</span>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
          <div style={{ flex: "1 1 auto", minWidth: 0 }}>
            <TextInput type="url" aria-label="ลิงก์รูป" value={link} onChange={(e) => setLink(e.target.value)} placeholder="หรือวางลิงก์รูป https://"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }} />
          </div>
          <Button type="button" variant="ghost" size="sm" icon={Link2} disabled={!link.trim() || room <= 0} onClick={addLink}>เพิ่มลิงก์</Button>
        </div>
        {done && <FieldMessage tone="success">กดบันทึกเพื่อใช้ภาพเพิ่มเติมชุดนี้</FieldMessage>}
        {error && <FieldMessage>{error}</FieldMessage>}
      </div>
    </Field>
  );
}
