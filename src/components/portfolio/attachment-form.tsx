"use client";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActionState } from "@/lib/action";
import { createClient } from "@/lib/supabase/client";
import { Download, ExternalLink, Upload } from "@/components/ui/icons";
import { Checkbox, Field, FileInput, FormMessage, FormPendingProvider, FormResultProvider, SubmitButton, TextInput } from "@/components/ui/forms";

type Save = (prev: ActionState, fd: FormData) => Promise<ActionState>;
type Start = (size: number) => Promise<{ path: string; token: string } | { error: string }>;

const PDF_MAX = 10 * 1024 * 1024;

/**
 * Link and/or PDF for the full portfolio. A chosen PDF is uploaded straight to
 * Storage through a one-time signed URL, then the server checks it and saves it.
 */
export function PortfolioAttachmentForm({ save, start, url, fileUrl }: {
  save: Save; start: Start; url: string | null; fileUrl: string | null;
}) {
  const [state, run, pending] = useActionState(save, {});
  const [local, setLocal] = useState<ActionState | null>(null);
  const [uploading, setUploading] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const shown = local ?? state;

  useEffect(() => {
    if (!state.ok) return;
    const input = ref.current?.querySelector<HTMLInputElement>('input[type="file"]');
    if (input) input.value = "";
    router.refresh();
  }, [state, router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLocal(null);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get("file");
    fd.delete("file");
    if (file instanceof File && file.size > 0) {
      if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return setLocal({ fieldErrors: { file: "เลือกไฟล์ PDF เท่านั้น" } });
      if (file.size > PDF_MAX) return setLocal({ fieldErrors: { file: "ไฟล์ PDF ต้องมีขนาดไม่เกิน 10 MB" } });
      setUploading(true);
      try {
        const ticket = await start(file.size);
        if ("error" in ticket) return setLocal({ fieldErrors: { file: ticket.error } });
        const { error } = await createClient().storage.from("portfolio")
          .uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: "application/pdf" });
        if (error) return setLocal({ fieldErrors: { file: "อัปโหลดไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง" } });
        fd.set("uploaded_path", ticket.path);
      } finally {
        setUploading(false);
      }
    }
    startTransition(() => run(fd));
  }

  return (
    <FormResultProvider value={shown}>
      <FormPendingProvider value={pending || uploading}>
        <form ref={ref} onSubmit={onSubmit} className="stack" noValidate>
          <Field label="ลิงก์ portfolio" name="portfolio_url" optional hint="เช่น ลิงก์ Google Drive หรือ Canva ตั้งค่าแชร์เป็น “ทุกคนที่มีลิงก์” ก่อน">
            <TextInput name="portfolio_url" type="url" inputMode="url" defaultValue={url ?? ""} maxLength={500} placeholder="https://drive.google.com/..." />
          </Field>
          <Field label="ไฟล์ PDF" name="file" optional hint={fileUrl ? "อัปโหลดไฟล์ใหม่เพื่อแทนที่ไฟล์เดิม · ไม่เกิน 10 MB" : "ไม่เกิน 10 MB"}>
            <FileInput name="file" accept="application/pdf,.pdf" />
          </Field>
          {fileUrl && (
            <div className="stack-sm">
              <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="sc-body-sm"><Download size={14} aria-hidden /> เปิดไฟล์ PDF ปัจจุบัน</a>
              <Checkbox name="remove_file" label="ลบไฟล์ PDF นี้" />
            </div>
          )}
          {url && <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="sc-body-sm"><ExternalLink size={14} aria-hidden /> เปิดลิงก์ปัจจุบัน</a>}
          <FormMessage />
          <div><SubmitButton icon={Upload} pendingText={uploading ? "กำลังอัปโหลด" : "กำลังบันทึก"}>บันทึก</SubmitButton></div>
        </form>
      </FormPendingProvider>
    </FormResultProvider>
  );
}
