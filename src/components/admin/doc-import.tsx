"use client";
import { useState } from "react";
import { FileText, Globe, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ActionState } from "@/lib/action";
import { DOC_IMPORT_LIMITS } from "@/lib/doc-import-limits";
import { ActionForm, Field, FileInput, FormMessage, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { prepareDocUpload, type DocImportInput } from "@/app/(app)/admin/ai-actions";

/**
 * Import from a PDF/poster file or from long pasted text. The file goes from the
 * browser straight to private storage, the server action reads it once with AI
 * and deletes it; the result is a draft the admin approves.
 */
export function DocImportForm({ action, disabled, what }: {
  action: (input: DocImportInput) => Promise<ActionState>;
  disabled?: boolean;
  /** "การแข่งขัน" or "ค่าย", used in hints. */
  what: string;
}) {
  const [stage, setStage] = useState<"" | "uploading" | "reading">("");

  async function run(_: ActionState, fd: FormData): Promise<ActionState> {
    const file = fd.get("file");
    const text = String(fd.get("text") ?? "");
    const link = String(fd.get("link") ?? "");
    const input: DocImportInput = { text, link };
    try {
      if (file instanceof File && file.size > 0) {
        if (!(DOC_IMPORT_LIMITS.types as readonly string[]).includes(file.type)) return { fieldErrors: { file: "ใช้ได้เฉพาะไฟล์ PDF, JPG, PNG หรือ WebP" } };
        if (file.size > DOC_IMPORT_LIMITS.maxFileBytes) return { fieldErrors: { file: "ไฟล์ต้องมีขนาดไม่เกิน 10 MB" } };
        setStage("uploading");
        const prep = await prepareDocUpload({ name: file.name, size: file.size, type: file.type });
        if (!prep.ok) return { error: prep.error };
        const { error } = await createClient().storage.from("portfolio").uploadToSignedUrl(prep.path, prep.token, file, { contentType: file.type });
        if (error) return { error: "อัปโหลดไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง" };
        input.path = prep.path;
        input.name = file.name;
      } else if (text.trim().length < 40) {
        return { fieldErrors: { text: "เลือกไฟล์ หรือวางข้อความประกาศอย่างน้อย 40 ตัวอักษร" } };
      }
      setStage("reading");
      return await action(input);
    } finally {
      setStage("");
    }
  }

  return (
    <ActionForm action={run} className="stack" resetOnSuccess>
      <Field label="ไฟล์ประกาศ" name="file" optional hint="PDF หรือรูปโปสเตอร์ (JPG, PNG, WebP) ไม่เกิน 10 MB ไฟล์จะถูกลบทันทีหลัง AI อ่านเสร็จ">
        <FileInput name="file" accept={DOC_IMPORT_LIMITS.types.join(",")} disabled={disabled} />
      </Field>
      <Field label="หรือวางข้อความ" name="text" optional hint={`คัดลอกข้อความประกาศ${what}มาวางทั้งหมดได้เลย ไม่ต้องจัดรูปแบบ`}>
        <Textarea name="text" rows={6} maxLength={DOC_IMPORT_LIMITS.maxTextChars} placeholder={`รายละเอียด${what} วันปิดรับสมัคร คุณสมบัติผู้สมัคร ...`} disabled={disabled} />
      </Field>
      <Field label="ลิงก์ทางการ" name="link" optional hint="ใส่ถ้าในเอกสารไม่มีลิงก์เว็บไซต์ผู้จัดหรือหน้ารับสมัคร">
        <TextInput name="link" type="url" placeholder="https://" icon={Globe} disabled={disabled} />
      </Field>
      <FormMessage />
      <div>
        <SubmitButton icon={stage === "uploading" ? FileText : Sparkles} disabled={disabled}
          pendingText={stage === "uploading" ? "กำลังอัปโหลดไฟล์" : "AI กำลังอ่านเอกสาร"}>อ่านด้วย AI</SubmitButton>
      </div>
    </ActionForm>
  );
}
