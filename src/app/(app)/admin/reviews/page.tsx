import type { Metadata } from "next";
import { ExternalLink } from "@/components/ui/icons";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { LEVELS } from "@/lib/domain/levels";
import { relative } from "@/lib/format";
import { Card, LinkButton } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { ActionForm, Field, FormMessage, Select, SubmitButton, Textarea } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { reviewSubmission } from "../actions";

export const metadata: Metadata = { title: "ตรวจงานปฏิบัติจริง" };

export default async function Reviews() {
  await requireAdmin();
  // Service role is used only after the admin check, to read submissions and the student's files.
  const admin = createAdminClient();
  const { data: subs } = await admin.from("practical_submissions")
    .select("id,user_id,link_url,file_path,reflection,created_at,assessments(title,skill_id),rubric_versions(version,descriptors)")
    .eq("status", "submitted").order("created_at").limit(30);
  const paths = (subs ?? []).map((s) => s.file_path).filter((p): p is string => !!p);
  const { data: signed } = paths.length ? await admin.storage.from("portfolio").createSignedUrls(paths, 900) : { data: [] };
  const ids = [...new Set((subs ?? []).map((s) => s.user_id))];
  const { data: people } = ids.length ? await admin.from("profiles").select("id,full_name,education_level").in("id", ids) : { data: [] };
  return (
    <Page>
      <PageHeader title="ตรวจงานปฏิบัติจริง" description="ให้ระดับตามเกณฑ์ (rubric) ของทักษะนั้น ผลจะถูกบันทึกถาวรและแจ้งนักเรียน" actions={<LinkButton href="/admin" variant="ghost">กลับ</LinkButton>} />
      {!subs?.length ? <Card><EmptyState title="ไม่มีงานรอตรวจ" /></Card> : subs.map((s) => {
        const url = s.file_path ? signed?.find((x) => x.path === s.file_path)?.signedUrl : null;
        const desc = (s.rubric_versions?.descriptors ?? {}) as Record<string, { can_do?: string }>;
        return (
          <Card key={s.id} title={s.assessments?.title} subtitle={`${people?.find((p) => p.id === s.user_id)?.full_name ?? "นักเรียน"} · ส่ง ${relative(s.created_at)} · เกณฑ์ v${s.rubric_versions?.version ?? "?"}`}>
            <div className="stack">
              <p data-no-translate className="sc-body-sm" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{s.reflection}</p>
              <div className="inline-form sc-body-sm">
                {s.link_url && <a href={s.link_url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink size={14} aria-hidden /> ลิงก์ผลงาน</a>}
                {url && <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden /> ไฟล์แนบ</a>}
              </div>
              <details><summary className="sc-body-sm">ดูเกณฑ์แต่ละระดับ</summary>
                <ul className="sc-body-sm">{LEVELS.map((l) => <li key={l.level}><strong>{l.level} {l.th}:</strong> {desc[String(l.level)]?.can_do ?? l.short}</li>)}</ul>
              </details>
              <ActionForm action={reviewSubmission} className="stack-sm">
                <input type="hidden" name="submission_id" value={s.id} />
                <div className="form-grid">
                  <Field label="ผลการตรวจ" name="decision" required><Select name="decision" options={[{ value: "reviewed", label: "ให้ระดับ" }, { value: "returned", label: "ส่งกลับให้แก้ไข" }]} /></Field>
                  <Field label="ระดับตามเกณฑ์" name="reviewed_level" optional><Select name="reviewed_level" placeholder="เลือกระดับ" options={LEVELS.map((l) => ({ value: l.level, label: `${l.level} · ${l.th}` }))} /></Field>
                </div>
                <Field label="ความเห็นถึงนักเรียน" name="reviewer_notes" required><Textarea name="reviewer_notes" rows={3} maxLength={2000} /></Field>
                <FormMessage />
                <div><SubmitButton size="sm">บันทึกผลการตรวจ</SubmitButton></div>
              </ActionForm>
            </div>
          </Card>
        );
      })}
    </Page>
  );
}
