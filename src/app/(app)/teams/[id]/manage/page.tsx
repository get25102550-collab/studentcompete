import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, FolderKanban, Plus, Trash2, UserMinus, UserSearch, X } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { levelsFor, skillNameMap } from "@/lib/data/teams";
import { LEVELS } from "@/lib/domain/levels";
import { relative } from "@/lib/format";
import { Avatar, Badge, Card, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ActionForm, ConfirmSubmit, Field, FormMessage, Select, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { SkillLevelBadge } from "@/components/ui/skill";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { TeamForm } from "../../team-form";
import { addPosition, cancelInvitation, decideApplication, deletePosition, deleteTeam, removeMember, togglePosition, updateMemberTitle, updateTeam } from "../../actions";

export const metadata: Metadata = { title: "จัดการทีม" };

export default async function ManageTeam({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; decided?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data: t } = await supabase.from("teams").select("id,name,description,requirements,competition_id,capacity,is_recruiting,owner_id,team_members(user_id,role,position_title),team_positions(id,title,skill_id,min_level,description,is_open)").eq("id", id).maybeSingle();
  if (!t) notFound();
  if (t.owner_id !== user.id) redirect(`/teams/${id}`);
  const [{ data: apps }, { data: invs }, { data: comps }, names] = await Promise.all([
    supabase.from("team_applications").select("id,user_id,message,created_at,team_positions(title)").eq("team_id", id).eq("status", "pending").order("created_at"),
    supabase.from("team_invitations").select("id,invitee_id,created_at").eq("team_id", id).eq("status", "pending"),
    supabase.from("competitions").select("id,title").eq("is_published", true).order("title"),
    skillNameMap(),
  ]);
  const people = [...new Set([...t.team_members.map((m) => m.user_id), ...(apps ?? []).map((a) => a.user_id), ...(invs ?? []).map((i) => i.invitee_id)])];
  const [{ data: cards }, lv] = await Promise.all([
    supabase.from("profile_cards").select("id,full_name,institution,education_level,academic_year").in("id", people),
    levelsFor((apps ?? []).map((a) => a.user_id)),
  ]);
  const nameOf = (u: string) => cards?.find((c) => c.id === u)?.full_name ?? "นักเรียน";
  const full = t.team_members.length >= t.capacity;
  const skillOpts = [...names.entries()].map(([value, label]) => ({ value, label }));

  return (
    <Page>
      <PageHeader eyebrow="จัดการทีม" title={t.name} actions={<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <LinkButton href={`/teams/${id}/workspace`} icon={FolderKanban}>พื้นที่ทำงาน</LinkButton>
        <LinkButton href="/teams/teammates" variant="outline" icon={UserSearch}>หาคนเชิญ</LinkButton></div>} />
      {sp.decided === "accepted" && <Alert tone="success" title="รับเข้าทีมแล้ว">สมาชิกใหม่ได้รับการแจ้งเตือน และเข้าพื้นที่ทำงานของทีมได้ทันที</Alert>}
      {sp.decided === "declined" && <Alert tone="info">ปฏิเสธคำขอแล้ว ผู้สมัครได้รับการแจ้งเตือน</Alert>}
      {sp.created && <Alert tone="success" title="สร้างทีมแล้ว">เพิ่มตำแหน่งที่ต้องการ แล้วไปที่ “หาเพื่อนร่วมทีม” เพื่อส่งคำเชิญ</Alert>}
      <TwoCol side={380}>
        <div className="stack">
          <Card id="applications" title="คำขอเข้าร่วม" subtitle={apps?.length ? `รอพิจารณา ${apps.length} คำขอ` : undefined}>
            {full && !!apps?.length && <Alert tone="warning">ทีมเต็มแล้ว ต้องเพิ่มจำนวนสมาชิกสูงสุดก่อนจึงจะรับคนเพิ่มได้</Alert>}
            {!apps?.length ? <EmptyState title="ยังไม่มีคำขอใหม่" description="เมื่อมีนักเรียนขอเข้าร่วมทีม คุณจะได้รับการแจ้งเตือน" /> : apps.map((a) => {
              const c = cards?.find((x) => x.id === a.user_id);
              const l = lv.get(a.user_id);
              return (
                <div key={a.id} className="list-row" style={{ alignItems: "flex-start" }}>
                  <div className="person-row" style={{ flex: "1 1 280px" }}>
                    <Avatar name={c?.full_name ?? ""} size={36} />
                    <div className="stack-sm" style={{ gap: 4 }}>
                      <strong>{c?.full_name ?? "นักเรียน"}</strong>
                      <span className="sc-body-sm sc-muted">{[c?.institution, a.team_positions?.title && `สมัครตำแหน่ง ${a.team_positions.title}`, relative(a.created_at)].filter(Boolean).join(" · ")}</span>
                      {a.message && <p data-no-translate className="sc-body-sm sc-secondary" style={{ margin: 0, whiteSpace: "pre-wrap" }}>“{a.message}”</p>}
                      {l && l.size > 0 && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{[...l.entries()].slice(0, 4).map(([s, v]) => <span key={s} className="sc-body-sm" style={{ display: "inline-flex", gap: 4 }}>{names.get(s)} <SkillLevelBadge level={v} size="sm" /></span>)}</div>}
                    </div>
                  </div>
                  <div className="inline-form">
                    <ActionForm action={decideApplication} className="inline-form"><input type="hidden" name="application_id" value={a.id} /><input type="hidden" name="team_id" value={id} /><input type="hidden" name="accept" value="1" />
                      <SubmitButton size="sm" icon={Check} disabled={full}>รับเข้าทีม</SubmitButton><FormMessage /></ActionForm>
                    <ActionForm action={decideApplication} className="inline-form"><input type="hidden" name="application_id" value={a.id} /><input type="hidden" name="team_id" value={id} /><input type="hidden" name="accept" value="0" />
                      <SubmitButton size="sm" variant="outline" icon={X}>ปฏิเสธ</SubmitButton></ActionForm>
                  </div>
                </div>
              );
            })}
          </Card>
          <Card title="สมาชิก" subtitle={`${t.team_members.length}/${t.capacity} คน`}>
            {t.team_members.map((m) => (
              <div key={m.user_id} className="list-row">
                <div className="person-row" style={{ alignItems: "center" }}><Avatar name={nameOf(m.user_id)} size={32} /><span>{nameOf(m.user_id)}{m.role === "owner" && <> <Badge tone="navy" size="sm">หัวหน้าทีม</Badge></>}</span></div>
                <div className="inline-form">
                  <form action={updateMemberTitle} className="inline-form"><input type="hidden" name="team_id" value={id} /><input type="hidden" name="user_id" value={m.user_id} />
                    <input className="mini-select" name="position_title" defaultValue={m.position_title ?? ""} placeholder="บทบาทในทีม" maxLength={80} aria-label={`บทบาทของ ${nameOf(m.user_id)}`} />
                    <button className="sc-btn sc-btn--ghost sc-btn--sm" type="submit">บันทึก</button></form>
                  {m.role !== "owner" && <form action={removeMember}><input type="hidden" name="team_id" value={id} /><input type="hidden" name="user_id" value={m.user_id} />
                    <ConfirmSubmit icon={UserMinus} title={`นำ ${nameOf(m.user_id)} ออกจากทีม?`} description="งานที่มอบหมายให้คนนี้จะถูกปล่อยว่าง" confirmLabel="นำออก">นำออก</ConfirmSubmit></form>}
                </div>
              </div>
            ))}
          </Card>
          <Card title="คำเชิญที่รอคำตอบ">
            {!invs?.length ? <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ไม่มี · <Link href="/teams/teammates">หาเพื่อนร่วมทีม</Link></p> : invs.map((i) => (
              <div key={i.id} className="list-row"><span>{nameOf(i.invitee_id)} <span className="sc-body-sm sc-muted">· {relative(i.created_at)}</span></span>
                <form action={cancelInvitation}><input type="hidden" name="invitation_id" value={i.id} /><input type="hidden" name="team_id" value={id} />
                  <ConfirmSubmit title="ยกเลิกคำเชิญ?" confirmLabel="ยกเลิกคำเชิญ">ยกเลิก</ConfirmSubmit></form></div>
            ))}
          </Card>
        </div>
        <div className="stack">
          <Card title="ตำแหน่งที่ต้องการ">
            {t.team_positions.map((p) => (
              <div key={p.id} className="list-row">
                <div className="stack-sm" style={{ gap: 2 }}><strong>{p.title}</strong>
                  <span className="sc-body-sm sc-muted">{p.skill_id ? `${names.get(p.skill_id)} ระดับ ${p.min_level ?? 1}+` : "ไม่ระบุทักษะ"} · {p.is_open ? "เปิดรับ" : "ปิดแล้ว"}</span></div>
                <div className="inline-form">
                  <form action={togglePosition}><input type="hidden" name="team_id" value={id} /><input type="hidden" name="position_id" value={p.id} /><input type="hidden" name="open" value={p.is_open ? "0" : "1"} />
                    <button className="sc-btn sc-btn--ghost sc-btn--sm" type="submit">{p.is_open ? "ปิดรับ" : "เปิดรับ"}</button></form>
                  <form action={deletePosition}><input type="hidden" name="team_id" value={id} /><input type="hidden" name="position_id" value={p.id} />
                    <ConfirmSubmit icon={Trash2} variant="ghost" title="ลบตำแหน่งนี้?" confirmLabel="ลบ">ลบ</ConfirmSubmit></form>
                </div>
              </div>
            ))}
            <ActionForm action={addPosition} resetOnSuccess className="stack-sm" style={{ marginTop: 12 }}>
              <input type="hidden" name="team_id" value={id} />
              <Field label="ชื่อตำแหน่ง" name="title" required><TextInput name="title" placeholder="เช่น Data Analyst" maxLength={80} /></Field>
              <Field label="ทักษะที่ต้องการ" name="skill_id" optional><Select name="skill_id" placeholder="ไม่ระบุ" options={skillOpts} /></Field>
              <Field label="ระดับขั้นต่ำ" name="min_level" optional><Select name="min_level" placeholder="ไม่ระบุ" options={LEVELS.map((l) => ({ value: l.level, label: `${l.level} · ${l.th}` }))} /></Field>
              <Field label="รายละเอียด" name="description" optional><Textarea name="description" rows={2} maxLength={500} /></Field>
              <FormMessage />
              <div><SubmitButton size="sm" icon={Plus} variant="secondary">เพิ่มตำแหน่ง</SubmitButton></div>
            </ActionForm>
          </Card>
          <Card title="ข้อมูลทีม">
            <TeamForm action={updateTeam} competitions={comps ?? []} team={t} submitLabel="บันทึก" />
          </Card>
          <Card title="ลบทีม" variant="muted">
            <p className="sc-body-sm sc-secondary" style={{ marginTop: 0 }}>ข้อมูลในพื้นที่ทำงาน งาน ไฟล์ และโพสต์ทั้งหมดของทีมจะถูกลบถาวร</p>
            <form action={deleteTeam}><input type="hidden" name="team_id" value={id} />
              <ConfirmSubmit icon={Trash2} title={`ลบทีม ${t.name}?`} description="ลบแล้วกู้คืนไม่ได้ สมาชิกทุกคนจะเข้าพื้นที่ทำงานไม่ได้อีก" confirmLabel="ลบทีมถาวร">ลบทีม</ConfirmSubmit></form>
          </Card>
        </div>
      </TwoCol>
    </Page>
  );
}
