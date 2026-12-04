import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Download, ExternalLink, Flag, Lock, MessageSquare, Paperclip, Plus, Trash2 } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { aiConfigured } from "@/lib/ai/gemini";
import { relative, thDate, todayISO } from "@/lib/format";
import { Avatar, Badge, Card, Ico, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState, ProgressBar } from "@/components/ui/feedback";
import { ActionForm, FileInput, ConfirmSubmit, Field, FormMessage, Select, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { Page, PageHeader, SectionTitle, TwoCol } from "@/components/ui/page";
import { AutoSelect } from "@/components/teams/auto-select";
import { AiTaskSuggestions } from "@/components/teams/ai-tasks";
import {
  addMilestone, addResource, addSuggestedTask, addTask, aiSuggestTasks, deleteMilestone, deleteResource, deleteTask, postMessage, saveOverview, toggleMilestone, updateTask,
} from "../../actions";

export const metadata: Metadata = { title: "พื้นที่ทำงานทีม" };
const COLS = [
  { id: "todo", label: "ต้องทำ" },
  { id: "in_progress", label: "กำลังทำ" },
  { id: "done", label: "เสร็จแล้ว" },
] as const;

export default async function Workspace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ joined?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id,name,owner_id,competitions(id,title,deadline),team_members(user_id,role,position_title)").eq("id", id).maybeSingle();
  if (!team) notFound();
  const isMember = team.team_members.some((m) => m.user_id === user.id);
  if (!isMember) {
    return (
      <Page narrow>
        <Card><EmptyState icon={Lock} title="พื้นที่ทำงานนี้เป็นของสมาชิกทีมเท่านั้น" description="ขอเข้าร่วมทีมก่อน เมื่อหัวหน้าทีมรับคุณแล้วจึงจะเห็นงานและไฟล์ของทีม"
          primary={<LinkButton href={`/teams/${id}`} size="sm">ดูหน้าทีม</LinkButton>} /></Card>
      </Page>
    );
  }
  const isOwner = team.owner_id === user.id;
  const [{ data: ws }, { data: tasks }, { data: ms }, { data: res }, { data: posts }, { data: cards }] = await Promise.all([
    supabase.from("team_workspaces").select("project_overview,updated_at").eq("team_id", id).maybeSingle(),
    supabase.from("team_tasks").select("id,title,description,status,assignee_id,milestone_id,due_date,created_by").eq("team_id", id).order("created_at"),
    supabase.from("team_milestones").select("id,title,due_date,completed_at").eq("team_id", id).order("due_date", { ascending: true, nullsFirst: false }),
    supabase.from("workspace_resources").select("id,title,url,file_path,file_size,uploaded_by,created_at").eq("team_id", id).order("created_at", { ascending: false }),
    supabase.from("team_posts").select("id,body,author_id,created_at").eq("team_id", id).order("created_at", { ascending: false }).limit(30),
    supabase.from("profile_cards").select("id,full_name").in("id", team.team_members.map((m) => m.user_id)),
  ]);
  const filePaths = (res ?? []).map((r) => r.file_path).filter((p): p is string => !!p);
  const { data: signed } = filePaths.length ? await supabase.storage.from("workspace").createSignedUrls(filePaths, 600) : { data: [] };
  const urlFor = (p: string) => signed?.find((s) => s.path === p)?.signedUrl;
  const nameOf = (u: string | null) => (u ? cards?.find((c) => c.id === u)?.full_name ?? "สมาชิก" : "ยังไม่มอบหมาย");
  const memberOpts = [{ value: "", label: "ยังไม่มอบหมาย" }, ...team.team_members.map((m) => ({ value: m.user_id, label: nameOf(m.user_id) }))];
  const msOpts = (ms ?? []).map((m) => ({ value: m.id, label: m.title }));
  const all = tasks ?? [];
  const done = all.filter((t) => t.status === "done").length;
  const msDone = (ms ?? []).filter((m) => m.completed_at).length;
  const today = todayISO();

  return (
    <Page>
      <PageHeader eyebrow="พื้นที่ทำงานส่วนตัวของทีม" title={team.name}
        description={team.competitions ? <>เตรียมแข่ง <Link href={`/competitions/${team.competitions.id}`}>{team.competitions.title}</Link>{team.competitions.deadline ? ` · ปิดรับ ${thDate(team.competitions.deadline)}` : ""}</> : undefined}
        meta={<div style={{ display: "flex", gap: 8, alignItems: "center" }}><Ico icon={Lock} size={14} /><span className="sc-body-sm sc-secondary">เห็นได้เฉพาะสมาชิก {team.team_members.length} คน</span></div>}
        actions={<LinkButton href={isOwner ? `/teams/${id}/manage` : `/teams/${id}`} variant="outline">{isOwner ? "จัดการทีม" : "หน้าทีม"}</LinkButton>} />

      {sp.joined && <Alert tone="success" title="ยินดีต้อนรับเข้าทีม">คุณเป็นสมาชิกของทีมแล้ว ดูงานที่ได้รับมอบหมายและพูดคุยกับทีมได้ที่นี่</Alert>}
      <div className="grid-3" data-stagger>
        <Card padding="compact"><ProgressBar value={done} max={Math.max(all.length, 1)} label="งานที่เสร็จ" valueText={`${done}/${all.length}`} /></Card>
        <Card padding="compact"><ProgressBar value={msDone} max={Math.max(ms?.length ?? 0, 1)} label="หมุดหมาย" valueText={`${msDone}/${ms?.length ?? 0}`} tone="navy" /></Card>
        <Card padding="compact"><ProgressBar value={all.filter((t) => t.assignee_id === user.id && t.status === "done").length} max={Math.max(all.filter((t) => t.assignee_id === user.id).length, 1)} label="งานของฉัน" valueText={`${all.filter((t) => t.assignee_id === user.id && t.status !== "done").length} ค้างอยู่`} /></Card>
      </div>

      <Card title="ภาพรวมโครงการ" subtitle={ws?.updated_at ? `แก้ไขล่าสุด ${relative(ws.updated_at)}` : undefined}>
        <ActionForm action={saveOverview} className="stack-sm">
          <input type="hidden" name="team_id" value={id} />
          <Textarea name="project_overview" defaultValue={ws?.project_overview ?? ""} rows={4} maxLength={4000} placeholder="แนวคิดโครงการ ปัญหาที่จะแก้ แผนการส่งผลงาน…" aria-label="ภาพรวมโครงการ" />
          <FormMessage />
          <div><SubmitButton size="sm" variant="secondary">บันทึก</SubmitButton></div>
        </ActionForm>
      </Card>

      <section className="stack">
        <SectionTitle>งาน</SectionTitle>
        {all.length === 0 && <Alert tone="info">ยังไม่มีงาน เพิ่มงานแรกด้านล่าง หรือให้ AI ช่วยแบ่งงานจากภาพรวมโครงการ</Alert>}
        <div className="kanban">
          {COLS.map((col) => {
            const list = all.filter((t) => t.status === col.id);
            return (
              <div key={col.id} className="kanban-col stack-sm" aria-label={col.label}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><strong>{col.label}</strong><Badge size="sm">{list.length}</Badge></div>
                {list.length === 0 && <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ว่าง</p>}
                {list.map((t) => {
                  const overdue = t.due_date && t.status !== "done" && t.due_date < today;
                  return (
                    <article key={t.id} className="sc-card sc-card--compact kanban-card" data-pop>
                      <div className="stack-sm" style={{ gap: 6 }}>
                        <strong className="sc-body-sm">{t.title}</strong>
                        {t.description && <span className="sc-body-sm sc-secondary clamp-2">{t.description}</span>}
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                          {t.due_date && <Badge size="sm" tone={overdue ? "error" : "neutral"} icon={CalendarDays}>{thDate(t.due_date)}</Badge>}
                          {t.milestone_id && <Badge size="sm" tone="outline" icon={Flag}>{ms?.find((m) => m.id === t.milestone_id)?.title}</Badge>}
                        </div>
                        <form action={updateTask} className="inline-form">
                          <input type="hidden" name="team_id" value={id} /><input type="hidden" name="task_id" value={t.id} />
                          <AutoSelect name="status" defaultValue={t.status} aria-label={`สถานะของ ${t.title}`} options={COLS.map((c) => ({ value: c.id, label: c.label }))} />
                        </form>
                        <form action={updateTask} className="inline-form">
                          <input type="hidden" name="team_id" value={id} /><input type="hidden" name="task_id" value={t.id} />
                          <AutoSelect name="assignee_id" defaultValue={t.assignee_id ?? ""} aria-label={`ผู้รับผิดชอบ ${t.title}`} options={memberOpts} />
                        </form>
                        {(t.created_by === user.id || isOwner) && (
                          <form action={deleteTask}><input type="hidden" name="team_id" value={id} /><input type="hidden" name="task_id" value={t.id} />
                            <ConfirmSubmit variant="ghost" icon={Trash2} title="ลบงานนี้?" confirmLabel="ลบ">ลบ</ConfirmSubmit></form>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            );
          })}
        </div>
        <TwoCol side={380}>
          <Card title="เพิ่มงาน">
            <ActionForm action={addTask} resetOnSuccess className="stack-sm">
              <input type="hidden" name="team_id" value={id} />
              <Field label="ชื่องาน" name="title" required><TextInput name="title" maxLength={160} /></Field>
              <Field label="รายละเอียด" name="description" optional><Textarea name="description" rows={2} maxLength={2000} /></Field>
              <div className="grid-2">
                <Field label="ผู้รับผิดชอบ" name="assignee_id" optional><Select name="assignee_id" options={memberOpts.slice(1)} placeholder="ยังไม่มอบหมาย" /></Field>
                <Field label="กำหนดส่ง" name="due_date" optional><TextInput name="due_date" type="date" /></Field>
              </div>
              {msOpts.length > 0 && <Field label="หมุดหมาย" name="milestone_id" optional><Select name="milestone_id" options={msOpts} placeholder="ไม่ระบุ" /></Field>}
              <FormMessage />
              <div><SubmitButton size="sm" icon={Plus}>เพิ่มงาน</SubmitButton></div>
            </ActionForm>
          </Card>
          <Card title="AI ช่วยแบ่งงาน" subtitle="เสนองานย่อยจากภาพรวมโครงการและการแข่งขัน คุณเลือกเองว่าจะเพิ่มงานไหน">
            {aiConfigured() ? <AiTaskSuggestions teamId={id} suggest={aiSuggestTasks} add={addSuggestedTask} />
              : <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ยังไม่ได้ตั้งค่า AI บนเซิร์ฟเวอร์นี้ คุณยังเพิ่มงานเองได้ตามปกติ</p>}
          </Card>
        </TwoCol>
      </section>

      <TwoCol side={380}>
        <div className="stack">
          <Card title="กระดานสนทนา" subtitle="เห็นเฉพาะสมาชิกทีม">
            <ActionForm action={postMessage} resetOnSuccess className="stack-sm">
              <input type="hidden" name="team_id" value={id} />
              <Textarea name="body" rows={2} maxLength={2000} placeholder="อัปเดตความคืบหน้า ถามคำถาม หรือแชร์ไอเดีย" aria-label="ข้อความ" />
              <FormMessage />
              <div><SubmitButton size="sm" icon={MessageSquare} variant="secondary">โพสต์</SubmitButton></div>
            </ActionForm>
            <div style={{ marginTop: 12 }}>
              {!posts?.length ? <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีโพสต์</p> : posts.map((p) => (
                <div key={p.id} className="feed-item">
                  <Avatar name={nameOf(p.author_id)} size={28} />
                  <div className="stack-sm" style={{ gap: 2, minWidth: 0 }}>
                    <span className="sc-body-sm"><strong>{nameOf(p.author_id)}</strong> <span className="sc-muted">· {relative(p.created_at)}</span></span>
                    <p data-no-translate className="sc-body-sm" style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{p.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="stack">
          <Card title="หมุดหมาย">
            {(ms ?? []).map((m) => (
              <div key={m.id} className="list-row">
                <form action={toggleMilestone} className="inline-form">
                  <input type="hidden" name="team_id" value={id} /><input type="hidden" name="milestone_id" value={m.id} /><input type="hidden" name="done" value={m.completed_at ? "0" : "1"} />
                  <button type="submit" className="ms-toggle" aria-pressed={!!m.completed_at} aria-label={m.completed_at ? `ทำเครื่องหมายว่ายังไม่เสร็จ: ${m.title}` : `ทำเครื่องหมายว่าเสร็จ: ${m.title}`} />
                  <span style={{ textDecoration: m.completed_at ? "line-through" : undefined }}>{m.title}</span>
                </form>
                <span className="inline-form">
                  {m.due_date && <span className="sc-body-sm sc-muted">{thDate(m.due_date)}</span>}
                  <form action={deleteMilestone}><input type="hidden" name="team_id" value={id} /><input type="hidden" name="milestone_id" value={m.id} />
                    <ConfirmSubmit variant="ghost" icon={Trash2} title="ลบหมุดหมายนี้?" description="งานที่ผูกกับหมุดหมายนี้จะยังอยู่" confirmLabel="ลบ">ลบ</ConfirmSubmit></form>
                </span>
              </div>
            ))}
            <ActionForm action={addMilestone} resetOnSuccess className="stack-sm" style={{ marginTop: 12 }}>
              <input type="hidden" name="team_id" value={id} />
              <div className="grid-2">
                <Field label="หมุดหมายใหม่" name="title" required><TextInput name="title" maxLength={120} placeholder="เช่น ส่งข้อเสนอโครงการ" /></Field>
                <Field label="วันที่" name="due_date" optional><TextInput name="due_date" type="date" /></Field>
              </div>
              <FormMessage />
              <div><SubmitButton size="sm" variant="secondary" icon={Plus}>เพิ่มหมุดหมาย</SubmitButton></div>
            </ActionForm>
          </Card>
          <Card title="ไฟล์และลิงก์">
            {(res ?? []).map((r) => {
              const href = r.file_path ? urlFor(r.file_path) : r.url;
              return (
                <div key={r.id} className="list-row">
                  <div className="stack-sm" style={{ gap: 2, minWidth: 0 }}>
                    {href ? <a href={href} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                      <Ico icon={r.file_path ? Download : ExternalLink} size={14} />{r.title}</a> : <span>{r.title}</span>}
                    <span className="sc-body-sm sc-muted">{nameOf(r.uploaded_by)} · {relative(r.created_at)}{r.file_size ? ` · ${(r.file_size / 1024 / 1024).toFixed(1)} MB` : ""}</span>
                  </div>
                  {(r.uploaded_by === user.id || isOwner) && (
                    <form action={deleteResource}><input type="hidden" name="team_id" value={id} /><input type="hidden" name="resource_id" value={r.id} />
                      <ConfirmSubmit variant="ghost" icon={Trash2} title="ลบไฟล์นี้?" confirmLabel="ลบ">ลบ</ConfirmSubmit></form>
                  )}
                </div>
              );
            })}
            <ActionForm action={addResource} resetOnSuccess className="stack-sm" style={{ marginTop: 12 }}>
              <input type="hidden" name="team_id" value={id} />
              <Field label="ชื่อ" name="title" required><TextInput name="title" maxLength={160} /></Field>
              <Field label="ลิงก์" name="url" optional><TextInput name="url" type="url" placeholder="https://" /></Field>
              <Field label="หรือแนบไฟล์" name="file" optional hint="PDF, รูปภาพ, Word, PowerPoint, Excel, CSV, TXT, ZIP ไม่เกิน 10 MB">
                <FileInput name="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.pptx,.xlsx,.csv,.txt,.zip" />
              </Field>
              <FormMessage />
              <div><SubmitButton size="sm" variant="secondary" icon={Paperclip} pendingText="กำลังอัปโหลด">เพิ่ม</SubmitButton></div>
            </ActionForm>
          </Card>
        </div>
      </TwoCol>
    </Page>
  );
}
