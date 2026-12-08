"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifySavedTeam, runInterestTeams, sendInvitationEmail } from "@/lib/email/jobs";
import { emailConfigured } from "@/lib/email/send";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOnboardedUser } from "@/lib/auth";
import { fieldErrorsFrom, friendlyDbError, type ActionState } from "@/lib/action";
import { applicationSchema, bool, invitationSchema, milestoneSchema, positionSchema, str, taskSchema, teamSchema } from "@/lib/validation";
import { validateUpload } from "@/lib/uploads";
import { suggestTasks } from "@/lib/ai/features";
import { AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import type { TaskBreakdown } from "@/lib/ai/schemas";

const nil = (v: string) => (v === "" ? null : v);
const ok = (message: string, ...paths: string[]): ActionState => { paths.forEach((p) => revalidatePath(p)); return { ok: true, message }; };

// ---------------- Teams ----------------
/** After the response: tell students who saved the team's competition (email + in-app), then students whose interests match it. */
function notifySaversLater(teamId: string) {
  after(async () => {
    const db = createAdminClient();
    try { await notifySavedTeam(db, teamId); }
    catch (e) { console.error("[saved team email]", (e as Error).message); }
    // Then students whose interests match the competition (savers are skipped there).
    try { await runInterestTeams(db, { teamIds: [teamId] }); }
    catch (e) { console.error("[interest team email]", (e as Error).message); }
  });
}

export async function createTeam(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = teamSchema.safeParse({ name: str(fd, "name"), description: str(fd, "description"), requirements: str(fd, "requirements"), competition_id: str(fd, "competition_id"), capacity: str(fd, "capacity"), is_recruiting: bool(fd, "is_recruiting") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.from("teams").insert({ ...parsed.data, competition_id: parsed.data.competition_id ?? null, owner_id: user.id }).select("id").single();
  if (error || !data) return { error: friendlyDbError(error) };
  if (parsed.data.competition_id && parsed.data.is_recruiting) notifySaversLater(data.id);
  redirect(`/teams/${data.id}/manage?created=1`);
}

export async function updateTeam(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOnboardedUser();
  const id = str(fd, "team_id");
  const parsed = teamSchema.safeParse({ name: str(fd, "name"), description: str(fd, "description"), requirements: str(fd, "requirements"), competition_id: str(fd, "competition_id"), capacity: str(fd, "capacity"), is_recruiting: bool(fd, "is_recruiting") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  // RLS: only the owner can update. Check that a row was actually changed.
  const { data, error } = await supabase.from("teams").update({ ...parsed.data, competition_id: parsed.data.competition_id ?? null }).eq("id", id).select("id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "คุณไม่มีสิทธิ์แก้ไขทีมนี้" };
  // Picking a competition later (or reopening) also tells students who saved it; each student hears about a team once.
  if (parsed.data.competition_id && parsed.data.is_recruiting) notifySaversLater(id);
  return ok("บันทึกข้อมูลทีมแล้ว", `/teams/${id}`, `/teams/${id}/manage`);
}

export async function deleteTeam(fd: FormData) {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const id = str(fd, "team_id");
  // Remove workspace files first (storage RLS allows members); then the team row cascades.
  const { data: own } = await supabase.from("teams").select("id").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!own) redirect("/teams/mine?error=forbidden");
  const { data: files } = await supabase.from("workspace_resources").select("file_path").eq("team_id", id).not("file_path", "is", null);
  const paths = (files ?? []).map((f) => f.file_path!).filter(Boolean);
  if (paths.length) await supabase.storage.from("workspace").remove(paths);
  const { data } = await supabase.from("teams").delete().eq("id", id).select("id");
  if (!data?.length) redirect("/teams/mine?error=forbidden");
  redirect("/teams/mine?deleted=1");
}

export async function addPosition(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOnboardedUser();
  const parsed = positionSchema.safeParse({ team_id: str(fd, "team_id"), title: str(fd, "title"), skill_id: nil(str(fd, "skill_id")), min_level: nil(str(fd, "min_level")), description: str(fd, "description") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("team_positions").insert({ ...parsed.data, skill_id: parsed.data.skill_id ?? null, min_level: parsed.data.min_level ?? null });
  if (error) return { error: friendlyDbError(error) };
  return ok("เพิ่มตำแหน่งแล้ว", `/teams/${parsed.data.team_id}/manage`);
}

export async function togglePosition(fd: FormData) {
  await requireOnboardedUser();
  const supabase = await createClient();
  await supabase.from("team_positions").update({ is_open: str(fd, "open") === "1" }).eq("id", str(fd, "position_id"));
  revalidatePath(`/teams/${str(fd, "team_id")}/manage`);
}

export async function deletePosition(fd: FormData) {
  await requireOnboardedUser();
  const supabase = await createClient();
  await supabase.from("team_positions").delete().eq("id", str(fd, "position_id"));
  revalidatePath(`/teams/${str(fd, "team_id")}/manage`);
}

// ---------------- Applications & invitations ----------------
export async function applyToTeam(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = applicationSchema.safeParse({ team_id: str(fd, "team_id"), position_id: nil(str(fd, "position_id")), message: str(fd, "message") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("team_applications").insert({ ...parsed.data, position_id: parsed.data.position_id ?? null, user_id: user.id });
  if (error) return { error: error.code === "23505" ? "คุณส่งคำขอเข้าทีมนี้ไว้แล้ว" : friendlyDbError(error) };
  return ok("ส่งคำขอแล้ว หัวหน้าทีมจะได้รับการแจ้งเตือน", `/teams/${parsed.data.team_id}`, "/teams/invitations");
}

async function rpc(name: "decide_application" | "withdraw_application" | "respond_invitation" | "cancel_invitation" | "leave_team" | "remove_member", args: Record<string, unknown>): Promise<string | null> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args as never);
  return error ? friendlyDbError(error) : null;
}

export async function decideApplication(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOnboardedUser();
  const accept = str(fd, "accept") === "1";
  const team = str(fd, "team_id");
  const err = await rpc("decide_application", { p_application: str(fd, "application_id"), p_accept: accept });
  if (err) return { error: err };
  revalidatePath("/teams/invitations");
  // The decided request disappears from the list, so confirm on the reloaded page instead.
  redirect(`/teams/${/^[0-9a-f-]{36}$/i.test(team) ? team : ""}/manage?decided=${accept ? "accepted" : "declined"}#applications`);
}

export async function withdrawApplication(fd: FormData) {
  await requireOnboardedUser();
  await rpc("withdraw_application", { p_application: str(fd, "application_id") });
  revalidatePath("/teams/invitations");
}

export async function inviteStudent(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = invitationSchema.safeParse({ team_id: str(fd, "team_id"), invitee_id: str(fd, "invitee_id"), position_id: nil(str(fd, "position_id")), message: str(fd, "message") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { data: member } = await supabase.from("team_members").select("user_id").eq("team_id", parsed.data.team_id).eq("user_id", parsed.data.invitee_id).maybeSingle();
  if (member) return { error: "นักเรียนคนนี้อยู่ในทีมแล้ว" };
  const { data: inv, error } = await supabase.from("team_invitations").insert({ ...parsed.data, position_id: parsed.data.position_id ?? null, inviter_id: user.id }).select("id").single();
  if (error || !inv) return { error: error?.code === "23505" ? "มีคำเชิญที่รอตอบอยู่แล้ว" : friendlyDbError(error) };
  // Email the invitee after the response is sent, so inviting never waits on the mail provider.
  if (emailConfigured()) {
    after(async () => {
      try { await sendInvitationEmail(createAdminClient(), inv.id); }
      catch (e) { console.error("[invite email]", (e as Error).message); }
    });
  }
  return ok("ส่งคำเชิญแล้ว", "/teams/teammates", "/teams/invitations");
}

export async function respondInvitation(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOnboardedUser();
  const accept = str(fd, "accept") === "1";
  const supabase = await createClient();
  const { data: inv } = await supabase.from("team_invitations").select("team_id").eq("id", str(fd, "invitation_id")).maybeSingle();
  const err = await rpc("respond_invitation", { p_invitation: str(fd, "invitation_id"), p_accept: accept });
  if (err) return { error: err };
  revalidatePath("/", "layout");
  if (accept && inv) redirect(`/teams/${inv.team_id}/workspace?joined=1`);
  return ok("ปฏิเสธคำเชิญแล้ว", "/teams/invitations");
}

export async function cancelInvitation(fd: FormData) {
  await requireOnboardedUser();
  await rpc("cancel_invitation", { p_invitation: str(fd, "invitation_id") });
  revalidatePath("/teams/invitations");
  revalidatePath(`/teams/${str(fd, "team_id")}/manage`);
}

export async function leaveTeam(fd: FormData) {
  await requireOnboardedUser();
  const err = await rpc("leave_team", { p_team: str(fd, "team_id") });
  redirect(err ? `/teams/${str(fd, "team_id")}?error=${encodeURIComponent(err)}` : "/teams/mine?left=1");
}

export async function removeMember(fd: FormData) {
  await requireOnboardedUser();
  await rpc("remove_member", { p_team: str(fd, "team_id"), p_user: str(fd, "user_id") });
  revalidatePath(`/teams/${str(fd, "team_id")}/manage`);
}

export async function updateMemberTitle(fd: FormData) {
  await requireOnboardedUser();
  const supabase = await createClient();
  const title = str(fd, "position_title").trim().slice(0, 80);
  await supabase.from("team_members").update({ position_title: title || null }).eq("team_id", str(fd, "team_id")).eq("user_id", str(fd, "user_id"));
  revalidatePath(`/teams/${str(fd, "team_id")}/manage`);
}

// ---------------- Workspace ----------------
export async function saveOverview(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOnboardedUser();
  const team = str(fd, "team_id");
  const text = str(fd, "project_overview").trim();
  if (text.length > 4000) return { fieldErrors: { project_overview: "ไม่เกิน 4,000 ตัวอักษร" } };
  const supabase = await createClient();
  const { data, error } = await supabase.from("team_workspaces").update({ project_overview: text || null, updated_at: new Date().toISOString() }).eq("team_id", team).select("team_id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "คุณไม่มีสิทธิ์แก้ไขพื้นที่ทำงานนี้" };
  return ok("บันทึกภาพรวมโครงการแล้ว", `/teams/${team}/workspace`);
}

export async function addTask(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = taskSchema.safeParse({ team_id: str(fd, "team_id"), title: str(fd, "title"), description: str(fd, "description"), assignee_id: nil(str(fd, "assignee_id")), milestone_id: nil(str(fd, "milestone_id")), due_date: str(fd, "due_date") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("team_tasks").insert({ ...parsed.data, assignee_id: parsed.data.assignee_id ?? null, milestone_id: parsed.data.milestone_id ?? null, due_date: parsed.data.due_date ?? null, created_by: user.id });
  if (error) return { error: friendlyDbError(error) };
  return ok("เพิ่มงานแล้ว", `/teams/${parsed.data.team_id}/workspace`);
}

export async function updateTask(fd: FormData) {
  await requireOnboardedUser();
  const supabase = await createClient();
  const patch: { status?: "todo" | "in_progress" | "done"; assignee_id?: string | null } = {};
  const status = str(fd, "status");
  if (status === "todo" || status === "in_progress" || status === "done") patch.status = status;
  if (fd.has("assignee_id")) patch.assignee_id = nil(str(fd, "assignee_id"));
  await supabase.from("team_tasks").update(patch).eq("id", str(fd, "task_id"));
  revalidatePath(`/teams/${str(fd, "team_id")}/workspace`);
}

export async function deleteTask(fd: FormData) {
  await requireOnboardedUser();
  const supabase = await createClient();
  await supabase.from("team_tasks").delete().eq("id", str(fd, "task_id"));
  revalidatePath(`/teams/${str(fd, "team_id")}/workspace`);
}

export async function addMilestone(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOnboardedUser();
  const parsed = milestoneSchema.safeParse({ team_id: str(fd, "team_id"), title: str(fd, "title"), due_date: str(fd, "due_date") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("team_milestones").insert({ ...parsed.data, due_date: parsed.data.due_date ?? null });
  if (error) return { error: friendlyDbError(error) };
  return ok("เพิ่มหมุดหมายแล้ว", `/teams/${parsed.data.team_id}/workspace`);
}

export async function toggleMilestone(fd: FormData) {
  await requireOnboardedUser();
  const supabase = await createClient();
  await supabase.from("team_milestones").update({ completed_at: str(fd, "done") === "1" ? new Date().toISOString() : null }).eq("id", str(fd, "milestone_id"));
  revalidatePath(`/teams/${str(fd, "team_id")}/workspace`);
}

export async function deleteMilestone(fd: FormData) {
  await requireOnboardedUser();
  const supabase = await createClient();
  await supabase.from("team_milestones").delete().eq("id", str(fd, "milestone_id"));
  revalidatePath(`/teams/${str(fd, "team_id")}/workspace`);
}

export async function addResource(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const team = str(fd, "team_id");
  const title = str(fd, "title").trim();
  const url = str(fd, "url").trim();
  if (title.length < 1 || title.length > 160) return { fieldErrors: { title: "กรอกชื่อไฟล์หรือลิงก์ (ไม่เกิน 160 ตัวอักษร)" } };
  if (url && !/^https?:\/\/\S+$/i.test(url)) return { fieldErrors: { url: "ลิงก์ต้องขึ้นต้นด้วย https://" } };
  const supabase = await createClient();
  const file = fd.get("file") as File | null;
  const v = await validateUpload(file, "workspace", team);
  if (v && !v.ok) return { fieldErrors: { file: v.error } };
  if (!v && !url) return { fieldErrors: { url: "ใส่ลิงก์หรือแนบไฟล์อย่างน้อย 1 อย่าง" } };
  let path: string | null = null;
  if (v?.ok) {
    // Storage RLS allows uploads only for members of this team.
    const up = await supabase.storage.from("workspace").upload(v.path, file!, { contentType: v.contentType });
    if (up.error) return { error: "อัปโหลดไม่สำเร็จ หรือคุณไม่ได้เป็นสมาชิกทีมนี้" };
    path = v.path;
  }
  const { error } = await supabase.from("workspace_resources").insert({ team_id: team, title, url: url || null, file_path: path, file_size: file?.size || null, uploaded_by: user.id });
  if (error) {
    if (path) await supabase.storage.from("workspace").remove([path]);
    return { error: friendlyDbError(error) };
  }
  return ok("เพิ่มไฟล์แล้ว", `/teams/${team}/workspace`);
}

export async function deleteResource(fd: FormData) {
  await requireOnboardedUser();
  const supabase = await createClient();
  const { data } = await supabase.from("workspace_resources").delete().eq("id", str(fd, "resource_id")).select("file_path");
  const p = data?.[0]?.file_path;
  if (p) await supabase.storage.from("workspace").remove([p]);
  revalidatePath(`/teams/${str(fd, "team_id")}/workspace`);
}

export async function postMessage(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const team = str(fd, "team_id");
  const body = str(fd, "body").trim();
  if (!body || body.length > 2000) return { fieldErrors: { body: "ข้อความ 1–2,000 ตัวอักษร" } };
  const supabase = await createClient();
  const { error } = await supabase.from("team_posts").insert({ team_id: team, author_id: user.id, body });
  if (error) return { error: friendlyDbError(error) };
  return ok("โพสต์แล้ว", `/teams/${team}/workspace`);
}

export type SuggestState = ActionState & { tasks?: TaskBreakdown["tasks"] };
export async function aiSuggestTasks(teamId: string): Promise<SuggestState> {
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id,name,description,competitions(title,category,description)").eq("id", teamId).maybeSingle();
  const { data: ws } = await supabase.from("team_workspaces").select("project_overview").eq("team_id", teamId).maybeSingle();
  if (!team || !ws) return { error: "คุณไม่ได้เป็นสมาชิกทีมนี้" };
  const { data: ms } = await supabase.from("team_milestones").select("title,due_date").eq("team_id", teamId);
  const { data: tasks } = await supabase.from("team_tasks").select("title,status").eq("team_id", teamId);
  const res = await suggestTasks(user.id, teamId, { team: team.name, description: team.description, competition: team.competitions, overview: ws.project_overview, milestones: ms, existing_tasks: tasks, education_level: profile.education_level });
  if (!res.ok) return { error: AI_FAILURE_TEXT[res.reason] };
  return { ok: true, tasks: res.data.tasks };
}

export async function addSuggestedTask(fd: FormData) {
  const { user } = await requireOnboardedUser();
  const parsed = taskSchema.safeParse({ team_id: str(fd, "team_id"), title: str(fd, "title"), description: str(fd, "description") });
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.from("team_tasks").insert({ team_id: parsed.data.team_id, title: parsed.data.title, description: parsed.data.description ?? null, created_by: user.id });
  revalidatePath(`/teams/${parsed.data.team_id}/workspace`);
}
