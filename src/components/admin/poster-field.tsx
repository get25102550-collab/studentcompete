"use client";
import { useRef, useState } from "react";
import { ImageUp, X } from "lucide-react";
import { Field, FieldMessage, TextInput } from "@/components/ui/forms";
import { Button } from "@/components/ui/core";
import { createClient } from "@/lib/supabase/client";
import { POSTER_BUCKET, checkPosterFile } from "@/lib/posters";
import { createPosterUpload } from "@/app/(app)/admin/poster-actions";

/** Poster for a competition or camp: upload an image from the computer, or paste a link. */
export function PosterField({ defaultValue }: { defaultValue?: string | null }) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setError(null);
    setDone(false);
    const bad = checkPosterFile(file);
    if (bad) return setError(bad);
    setBusy(true);
    try {
      const r = await createPosterUpload(file.type, file.size);
      if (!r.ok) return setError(r.error);
      const { error: upErr } = await createClient().storage.from(POSTER_BUCKET).uploadToSignedUrl(r.path, r.token, file, { contentType: file.type });
      if (upErr) return setError("อัปโหลดไม่สำเร็จ กรุณาลองใหม่");
      setUrl(r.publicUrl);
      setDone(true);
    } catch {
      setError("อัปโหลดไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <Field label="โปสเตอร์" name="poster_url" optional hint="อัปโหลดรูปจากเครื่อง (JPG, PNG, WebP ไม่เกิน 10 MB) หรือวางลิงก์ https:// ถ้าไม่มีระบบจะแสดงภาพแทน">
      <div className="row" style={{ alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="ตัวอย่างโปสเตอร์" style={{ width: 96, aspectRatio: "3/4", objectFit: "cover", borderRadius: 6, border: "1px solid var(--color-border)" }} />
        )}
        <div className="stack-sm" style={{ flex: "1 1 240px", minWidth: 0 }}>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
            <Button type="button" variant="outline" size="sm" icon={ImageUp} loading={busy} disabled={busy} onClick={() => fileRef.current?.click()}>
              {busy ? "กำลังอัปโหลด" : url ? "เปลี่ยนรูป" : "เลือกรูปจากเครื่อง"}
            </Button>
            {url && !busy && <Button type="button" variant="ghost" size="sm" icon={X} onClick={() => { setUrl(""); setDone(false); }}>เอารูปออก</Button>}
          </div>
          <TextInput name="poster_url" type="url" value={url} onChange={(e) => { setUrl(e.target.value); setDone(false); }} placeholder="https://" />
          {done && <FieldMessage tone="success">อัปโหลดแล้ว กดบันทึกเพื่อใช้รูปนี้</FieldMessage>}
          {error && <FieldMessage>{error}</FieldMessage>}
        </div>
      </div>
    </Field>
  );
}
