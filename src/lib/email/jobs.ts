import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { displayName } from "@/lib/action";
import { SITE_URL } from "@/lib/env";
import { todayISO } from "@/lib/format";
import { isoWeek, matchCamps, matchCompetitions, matchTeams, suggestSkills, type DigestCamp, type DigestCompetition, type DigestProfile, type DigestTeam } from "./matching";
import { announcementEmail, digestEmail, interestTeamEmail, invitationEmail, referralInviteEmail, portfolioInviteEmail, reminderEmail, savedTeamEmail, teamReminderEmail, type EmailKind, type Rendered } from "./templates";
import { planReferralInvites, REFERRAL_INVITE_EVERY_DAYS } from "./referral-invite";
import { isPortfolioPublic, planPortfolioInvites, PORTFOLIO_INVITE_EVERY_DAYS } from "./portfolio-invite";
import { REFERRAL_BADGE_AT, REFERRAL_POINTS, referralUrl } from "@/lib/referral";
import { INTEREST_TEAM_GAP_HOURS, planInterestTeams, type InterestTeam } from "./interest-team";
import { planReminders, qualificationsFor, REMIND_EVERY_DAYS, type SavedCompetition } from "./saved";
import { toLevelState, type LevelState } from "@/lib/domain/levels";
import { sendEmail, sendMany, type Outgoing, type SendResult } from "./send";

type Db = SupabaseClient<Database>;
type Prefs = Database["public"]["Tables"]["email_preferences"]["Row"];

/** Which preference switch controls each email type. */
export type PrefKey = "admin_news" | "daily_digest" | "team_updates" | "assessment_reminder" | "saved_competitions" | "referral_invites" | "portfolio_invites";
export const PREF_FOR: Record<EmailKind, PrefKey> = {
  announcement: "admin_news", daily_digest: "daily_digest", team_invitation: "team_updates", assessment_reminder: "assessment_reminder",
  team_reminder: "saved_competitions", saved_team: "saved_competitions", referral_invite: "referral_invites", portfolio_invite: "portfolio_invites",
};

export const prefsUrl = (token: string) => `${SITE_URL}/email/preferences?t=${token}`;
export const unsubscribeUrl = (token: string, kind: EmailKind) => `${SITE_URL}/email/preferences?t=${token}&off=${kind}`;
export const oneClickUrl = (token: string, kind: EmailKind) => `${SITE_URL}/api/email/unsubscribe?t=${token}&k=${kind}`;

const firstName = (full: string | null) => full?.trim().split(/\s+/)[0] || null;

export type Recipient = DigestProfile & { id: string; email: string; name: string | null; prefs: Prefs };

/** Onboarded students with a confirmed email, with their preferences. */
export async function loadRecipients(db: Db): Promise<Recipient[]> {
  const emails = new Map<string, string>();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    for (const u of data.users) if (u.email && u.email_confirmed_at && !u.banned_until) emails.set(u.id, u.email);
    if (data.users.length < 1000) break;
  }
  const [{ data: prefs, error: pe }, { data: profiles, error: pre }] = await Promise.all([
    db.from("email_preferences").select("*"),
    db.from("profiles").select("id,full_name,education_level,academic_year,interests,skills_to_develop,career_interests,competition_categories").not("onboarding_completed_at", "is", null),
  ]);
  if (pe) throw new Error(`email_preferences: ${pe.message}`);
  if (pre) throw new Error(`profiles: ${pre.message}`);
  const prefBy = new Map((prefs ?? []).map((p) => [p.user_id, p]));
  const out: Recipient[] = [];
  for (const p of profiles ?? []) {
    const email = emails.get(p.id), pr = prefBy.get(p.id);
    if (!email || !pr) continue;
    out.push({ ...p, email, name: firstName(p.full_name), prefs: pr });
  }
  return out;
}

async function log(db: Db, rows: { user_id: string | null; kind: string; ref: string; r: SendResult }[]) {
  if (!rows.length) return;
  const data = rows.map(({ user_id, kind, ref, r }) => ({
    user_id, kind, ref, status: r.ok ? "sent" : r.skipped ? "skipped" : "failed",
    provider_id: r.ok ? r.id : null, error: r.ok ? null : r.error.slice(0, 300),
  }));
  for (let i = 0; i < data.length; i += 500) {
    const { error } = await db.from("email_log").insert(data.slice(i, i + 500));
    if (error) console.error("[email log]", error.message);
  }
}

async function alreadySent(db: Db, kind: string, ref: string) {
  const { data } = await db.from("email_log").select("user_id").eq("kind", kind).eq("ref", ref).eq("status", "sent");
  return new Set((data ?? []).map((r) => r.user_id));
}

function outgoing(r: Recipient, kind: EmailKind, rendered: Rendered): Outgoing {
  return { ...rendered, to: r.email, tag: kind, oneClickUrl: oneClickUrl(r.prefs.unsubscribe_token, kind) };
}
const common = (r: { name: string | null; prefs: Prefs }, kind: EmailKind) => ({
  name: r.name, siteUrl: SITE_URL, prefsUrl: prefsUrl(r.prefs.unsubscribe_token), unsubscribeUrl: unsubscribeUrl(r.prefs.unsubscribe_token, kind),
});

// ---------------------------------------------------------------------------
// 1. Admin announcement
// ---------------------------------------------------------------------------
export async function sendAnnouncement(db: Db, id: string) {
  const { data: a } = await db.from("email_announcements").select("*").eq("id", id).single();
  if (!a) throw new Error("announcement not found");
  const all = await loadRecipients(db);
  const done = await alreadySent(db, "announcement", id);
  const to = all.filter((r) => r.prefs.admin_news && !done.has(r.id) && (a.audience === "all" || r.education_level === a.audience));
  await db.from("email_announcements").update({ recipient_count: to.length + done.size }).eq("id", id);

  const results = await sendMany(to.map((r) => outgoing(r, "announcement", announcementEmail({
    ...common(r, "announcement"), subject: a.subject, body: a.body, linkUrl: a.link_url, linkLabel: a.link_label,
  }))));
  await log(db, to.map((r, i) => ({ user_id: r.id, kind: "announcement", ref: id, r: results[i] })));

  // Also show it in the in-app notification list.
  const notes = to.map((r) => ({ user_id: r.id, kind: "announcement", title: a.subject, body: a.body.slice(0, 280), link: null }));
  for (let i = 0; i < notes.length; i += 500) await db.from("notifications").insert(notes.slice(i, i + 500));

  const sent = results.filter((r) => r.ok).length, failed = results.filter((r) => !r.ok && !("skipped" in r && r.skipped)).length;
  await db.from("email_announcements").update({
    status: failed && !sent ? "failed" : "sent", sent_count: done.size + sent, failed_count: failed, finished_at: new Date().toISOString(),
  }).eq("id", id);
  return { recipients: to.length, sent, failed, skipped: results.length - sent - failed };
}

// ---------------------------------------------------------------------------
// 2 + 3b. Daily digest
// ---------------------------------------------------------------------------
export async function runDailyDigest(db: Db, now = new Date()) {
  const today = todayISO();
  const since = new Date(now.getTime() - 3 * 86_400_000).toISOString();
  const [{ data: comps }, { data: camps }, { data: teams }, { data: skills }] = await Promise.all([
    db.from("competitions").select("id,title,organizer,category,deadline,eligibility_levels,min_year,max_year,competition_requirements(skill_id)")
      .eq("is_published", true).eq("is_sample", false).gte("published_at", since),
    db.from("camps").select("id,title,organizer,category,deadline,starts_on,eligibility_levels,min_year,max_year,fee")
      .eq("is_published", true).gte("published_at", since),
    db.from("teams").select("id,name,owner_id,team_members(user_id),team_positions(title,skill_id,is_open),competitions(title,category,eligibility_levels,min_year,max_year)")
      .eq("is_recruiting", true).gte("created_at", since),
    db.from("skills").select("id,code,name_th,name_en"),
  ]);
  const C: DigestCompetition[] = (comps ?? []).map((c) => ({ ...c, skill_ids: (c.competition_requirements ?? []).map((r) => r.skill_id) }));
  const K: DigestCamp[] = camps ?? [];
  const T: DigestTeam[] = (teams ?? []).map((t) => {
    const open = (t.team_positions ?? []).filter((p) => p.is_open);
    return {
      id: t.id, name: t.name, owner_id: t.owner_id, member_ids: (t.team_members ?? []).map((m) => m.user_id),
      competition: t.competitions ?? null,
      open_skill_ids: open.map((p) => p.skill_id).filter((x): x is number => x != null), open_positions: open.map((p) => p.title),
    };
  });
  if (!C.length && !K.length && !T.length) return { candidates: 0, sent: 0, failed: 0, skipped: 0 };

  const recipients = (await loadRecipients(db)).filter((r) => r.prefs.daily_digest || r.prefs.team_updates);
  const done = await alreadySent(db, "daily_digest", today);
  const { data: seenRows } = await db.from("email_digest_items").select("user_id,item_type,item_id")
    .in("item_id", [...C.map((x) => x.id), ...K.map((x) => x.id), ...T.map((x) => x.id)]);
  const seen = new Set((seenRows ?? []).map((s) => `${s.user_id}:${s.item_type}:${s.item_id}`));
  const unseen = (uid: string, type: string) => <X extends { item: { id: string } }>(m: X) => !seen.has(`${uid}:${type}:${m.item.id}`);

  const MAX = 6;
  const plans: { r: Recipient; msg: Outgoing; items: { item_type: string; item_id: string }[] }[] = [];
  for (const r of recipients) {
    if (done.has(r.id)) continue;
    const comp = r.prefs.daily_digest ? matchCompetitions(r, C, skills ?? [], today).filter(unseen(r.id, "competition")).slice(0, MAX) : [];
    const camp = r.prefs.daily_digest ? matchCamps(r, K, today).filter(unseen(r.id, "camp")).slice(0, MAX) : [];
    const team = r.prefs.team_updates ? matchTeams(r.id, r, T, skills ?? []).filter(unseen(r.id, "team")).slice(0, MAX) : [];
    if (!comp.length && !camp.length && !team.length) continue;
    const kind: EmailKind = comp.length || camp.length ? "daily_digest" : "team_invitation";
    plans.push({
      r, msg: outgoing(r, kind, digestEmail({ ...common(r, kind), competitions: comp, camps: camp, teams: team })),
      items: [...comp.map((m) => ({ item_type: "competition", item_id: m.item.id })), ...camp.map((m) => ({ item_type: "camp", item_id: m.item.id })), ...team.map((m) => ({ item_type: "team", item_id: m.item.id }))],
    });
  }
  const results = await sendMany(plans.map((p) => p.msg));
  await log(db, plans.map((p, i) => ({ user_id: p.r.id, kind: "daily_digest", ref: today, r: results[i] })));
  const delivered = plans.flatMap((p, i) => (results[i].ok ? p.items.map((it) => ({ user_id: p.r.id, ...it })) : []));
  for (let i = 0; i < delivered.length; i += 500) await db.from("email_digest_items").upsert(delivered.slice(i, i + 500), { ignoreDuplicates: true });
  const sent = results.filter((r) => r.ok).length, failed = results.filter((r) => !r.ok && !("skipped" in r && r.skipped)).length;
  return { candidates: C.length + K.length + T.length, sent, failed, skipped: results.length - sent - failed };
}

// ---------------------------------------------------------------------------
// 3a. Team invitation (called right after the invitation is created)
// ---------------------------------------------------------------------------
export async function sendInvitationEmail(db: Db, invitationId: string) {
  const { data: inv } = await db.from("team_invitations")
    .select("id,invitee_id,inviter_id,message,status,teams(name,competitions(title)),team_positions(title)").eq("id", invitationId).single();
  if (!inv || inv.status !== "pending") return { skipped: "not pending" };
  const [{ data: prefs }, { data: invitee }, { data: inviter }, { data: user }] = await Promise.all([
    db.from("email_preferences").select("*").eq("user_id", inv.invitee_id).maybeSingle(),
    db.from("profiles").select("full_name").eq("id", inv.invitee_id).maybeSingle(),
    // "*" so this still works before the username columns exist (migration 24).
    db.from("profiles").select("*").eq("id", inv.inviter_id).maybeSingle(),
    db.auth.admin.getUserById(inv.invitee_id),
  ]);
  const email = user?.user?.email;
  if (!prefs?.team_updates || !email || !user?.user?.email_confirmed_at) return { skipped: "opted out or no email" };
  const r = { name: firstName(invitee?.full_name ?? null), prefs };
  const rendered = invitationEmail({
    ...common(r, "team_invitation"), inviter: displayName(inviter) ?? "เพื่อนนักเรียน", team: inv.teams?.name ?? "ทีม",
    competition: inv.teams?.competitions?.title ?? null, position: inv.team_positions?.title ?? null, message: inv.message,
  });
  const res = await sendEmail({ ...rendered, to: email, tag: "team_invitation", oneClickUrl: oneClickUrl(prefs.unsubscribe_token, "team_invitation") });
  await log(db, [{ user_id: inv.invitee_id, kind: "team_invitation", ref: inv.id, r: res }]);
  return res;
}

// ---------------------------------------------------------------------------
// 4. Weekly assessment reminder
// ---------------------------------------------------------------------------
export async function runWeeklyReminder(db: Db, now = new Date()) {
  const ref = isoWeek(now);
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const recipients = (await loadRecipients(db)).filter((r) => r.prefs.assessment_reminder);
  const done = await alreadySent(db, "assessment_reminder", ref);
  const [{ data: skills }, { data: results }, { data: recentBank }] = await Promise.all([
    db.from("skills").select("id,code,name_th,name_en"),
    db.from("assessment_results").select("user_id,skill_id,created_at").eq("status", "assessed"),
    db.from("bank_attempts").select("user_id").gte("started_at", weekAgo),
  ]);
  const last = new Map<string, Map<number, string>>();
  const activeThisWeek = new Set((recentBank ?? []).map((b) => b.user_id));
  for (const x of results ?? []) {
    const m = last.get(x.user_id) ?? new Map<number, string>();
    if (!m.has(x.skill_id) || m.get(x.skill_id)! < x.created_at) m.set(x.skill_id, x.created_at);
    last.set(x.user_id, m);
    if (x.created_at >= weekAgo) activeThisWeek.add(x.user_id);
  }
  const plans: { r: Recipient; msg: Outgoing }[] = [];
  for (const r of recipients) {
    // Already assessed something this week: no nudge needed.
    if (done.has(r.id) || activeThisWeek.has(r.id)) continue;
    const mine = last.get(r.id) ?? new Map<number, string>();
    const suggested = suggestSkills(r, skills ?? [], mine, now);
    plans.push({ r, msg: outgoing(r, "assessment_reminder", reminderEmail({ ...common(r, "assessment_reminder"), skills: suggested, assessedCount: mine.size })) });
  }
  const sentRes = await sendMany(plans.map((p) => p.msg));
  await log(db, plans.map((p, i) => ({ user_id: p.r.id, kind: "assessment_reminder", ref, r: sentRes[i] })));
  const sent = sentRes.filter((r) => r.ok).length, failed = sentRes.filter((r) => !r.ok && !("skipped" in r && r.skipped)).length;
  return { week: ref, sent, failed, skipped: sentRes.length - sent - failed };
}

// ---------------------------------------------------------------------------
// 5. "ชวนตั้งทีม" for saved competitions (afternoon cron, every REMIND_EVERY_DAYS days)
// ---------------------------------------------------------------------------
export async function runSavedCompetitionReminders(db: Db, now = new Date()) {
  const today = todayISO();
  const { data: bookmarks, error } = await db.from("competition_bookmarks").select("user_id,competition_id,created_at");
  if (error) throw new Error(`competition_bookmarks: ${error.message}`);
  if (!bookmarks?.length) return { sent: 0, failed: 0, skipped: 0 };
  const compIds = [...new Set(bookmarks.map((b) => b.competition_id))];
  // A little under the full interval, so a run that starts a few minutes early still counts.
  const recentSince = new Date(now.getTime() - (REMIND_EVERY_DAYS * 24 - 3) * 3_600_000).toISOString();
  const [{ data: comps }, { data: teams }, { data: logRows }] = await Promise.all([
    db.from("competitions").select("id,title,deadline").in("id", compIds).eq("is_published", true),
    db.from("teams").select("competition_id,owner_id,is_recruiting,capacity,team_members(user_id)").in("competition_id", compIds),
    db.from("email_log").select("user_id").eq("kind", "team_reminder").eq("status", "sent").gte("created_at", recentSince),
  ]);
  const competitions = new Map<string, SavedCompetition>((comps ?? []).map((c) => [c.id, c]));
  const inTeam = new Set<string>(), openTeams = new Map<string, number>();
  for (const t of teams ?? []) {
    if (!t.competition_id) continue;
    const members = (t.team_members ?? []).map((m) => m.user_id);
    for (const uid of new Set([t.owner_id, ...members])) inTeam.add(`${uid}:${t.competition_id}`);
    if (t.is_recruiting && members.length < t.capacity) openTeams.set(t.competition_id, (openTeams.get(t.competition_id) ?? 0) + 1);
  }
  const plan = planReminders({
    bookmarks, competitions, inTeam, openTeams, today,
    recentlySent: new Set((logRows ?? []).map((r) => r.user_id).filter((u): u is string => !!u)),
    savedBefore: new Date(now.getTime() - 12 * 3_600_000).toISOString(),
  });
  if (!plan.size) return { sent: 0, failed: 0, skipped: 0 };

  const recipients = (await loadRecipients(db)).filter((r) => r.prefs.saved_competitions !== false && plan.has(r.id));
  const msgs = recipients.map((r) => outgoing(r, "team_reminder", teamReminderEmail({ ...common(r, "team_reminder"), items: plan.get(r.id)! })));
  const results = await sendMany(msgs);
  // One row per email; ref = the day, so a retried run never sends twice.
  await log(db, recipients.map((r, i) => ({ user_id: r.id, kind: "team_reminder", ref: today, r: results[i] })));
  const sent = results.filter((r) => r.ok).length, failed = results.filter((r) => !r.ok && !("skipped" in r && r.skipped)).length;
  return { sent, failed, skipped: results.length - sent - failed };
}

// ---------------------------------------------------------------------------
// 6. New team for a saved competition (right after the team is created, plus
//    a catch-up in the daily run for anything that did not go out)
// ---------------------------------------------------------------------------
export async function notifySavedTeam(db: Db, teamId: string) {
  const { data: t } = await db.from("teams")
    .select("id,name,description,requirements,capacity,is_recruiting,owner_id,competition_id,competitions(title,is_published),team_members(user_id),team_positions(title,skill_id,min_level,description,is_open)")
    .eq("id", teamId).maybeSingle();
  if (!t || !t.competition_id || !t.is_recruiting || !t.competitions?.is_published) return { skipped: "not a recruiting team for a published competition" };
  const members = new Set([t.owner_id, ...(t.team_members ?? []).map((m) => m.user_id)]);
  if (members.size >= t.capacity) return { skipped: "team full" };

  const { data: saved } = await db.from("competition_bookmarks").select("user_id").eq("competition_id", t.competition_id);
  const savers = new Set((saved ?? []).map((b) => b.user_id).filter((u) => !members.has(u)));
  if (!savers.size) return { recipients: 0 };
  // Skip students who already have a team for this competition.
  const { data: others } = await db.from("teams").select("owner_id,team_members(user_id)").eq("competition_id", t.competition_id).neq("id", t.id);
  for (const o of others ?? []) { savers.delete(o.owner_id); for (const m of o.team_members ?? []) savers.delete(m.user_id); }
  if (!savers.size) return { recipients: 0 };

  const ids = [...savers];
  const [{ data: leader }, { data: skills }, { data: levelRows }, { data: notified }] = await Promise.all([
    db.from("profiles").select("*").eq("id", t.owner_id).maybeSingle(),
    db.from("skills").select("id,name_th"),
    db.from("latest_skill_results").select("user_id,skill_id,level,status").in("user_id", ids),
    db.from("notifications").select("user_id").eq("kind", "saved_team").eq("link", `/teams/${t.id}`).in("user_id", ids),
  ]);
  // Respect a nickname the leader chose to show instead of their real name (profiles.username, if present).
  const nick = leader as { username?: string | null; show_username?: boolean | null } | null;
  const leaderName = (nick?.show_username && nick.username?.trim()) || leader?.full_name?.trim() || "เพื่อนนักเรียน";
  const competition = t.competitions.title;

  // In-app notification for everyone who saved it (once per team).
  const hasNote = new Set((notified ?? []).map((n) => n.user_id));
  const notes = ids.filter((u) => !hasNote.has(u)).map((u) => ({
    user_id: u, kind: "saved_team", link: `/teams/${t.id}`,
    title: `มีคนตั้งทีมสำหรับ ${competition} แล้ว`.slice(0, 200),
    body: `${leaderName} ตั้งทีม “${t.name}” สำหรับงานแข่งที่คุณบันทึกไว้ ดูคุณสมบัติที่หัวหน้าทีมต้องการแล้วขอเข้าร่วมได้`,
  }));
  if (notes.length) { const { error } = await db.from("notifications").insert(notes); if (error) console.error("[saved team note]", error.message); }

  const done = await alreadySent(db, "saved_team", t.id);
  const recipients = (await loadRecipients(db)).filter((r) => savers.has(r.id) && !done.has(r.id) && r.prefs.saved_competitions !== false);
  if (!recipients.length) return { recipients: 0, notified: notes.length };

  const names = new Map((skills ?? []).map((s) => [s.id, s.name_th]));
  const levels = new Map<string, Map<number, LevelState>>();
  for (const l of levelRows ?? []) {
    if (!l.user_id || l.skill_id == null || !l.status) continue;
    const m = levels.get(l.user_id) ?? new Map<number, LevelState>();
    m.set(l.skill_id, toLevelState({ status: l.status, level: l.level }));
    levels.set(l.user_id, m);
  }
  const open = (t.team_positions ?? []).filter((p) => p.is_open);
  const msgs = recipients.map((r) => outgoing(r, "saved_team", savedTeamEmail({
    ...common(r, "saved_team"), teamId: t.id, team: t.name, leader: leaderName, competition, description: t.description,
    requirements: t.requirements, positions: qualificationsFor(open, names, levels.get(r.id) ?? new Map()),
    members: members.size, capacity: t.capacity,
  })));
  const results = await sendMany(msgs);
  await log(db, recipients.map((r, i) => ({ user_id: r.id, kind: "saved_team", ref: t.id, r: results[i] })));
  const sent = results.filter((r) => r.ok).length, failed = results.filter((r) => !r.ok && !("skipped" in r && r.skipped)).length;
  return { recipients: recipients.length, notified: notes.length, sent, failed };
}

/** Daily catch-up: recruiting teams from the last 3 days whose saved-competition email did not go out. */
export async function runSavedTeamCatchUp(db: Db, now = new Date()) {
  const since = new Date(now.getTime() - 3 * 86_400_000).toISOString();
  const { data: teams } = await db.from("teams").select("id").eq("is_recruiting", true).not("competition_id", "is", null).gte("created_at", since);
  let sent = 0, failed = 0;
  for (const t of teams ?? []) {
    const r = await notifySavedTeam(db, t.id);
    sent += "sent" in r ? r.sent ?? 0 : 0; failed += "failed" in r ? r.failed ?? 0 : 0;
  }
  return { teams: teams?.length ?? 0, sent, failed };
}

// ---------------------------------------------------------------------------
// 6b. A team is recruiting for a competition that matches a student's interests
//     (right after the team is created, plus a daily catch-up that also covers
//     teams created before this email existed). Pref: team_updates.
//     Logged as kind "team_invitation" with ref INTEREST_TEAM_REF; each team a
//     student was told about goes into email_digest_items, so neither this
//     email nor the daily digest repeats it.
// ---------------------------------------------------------------------------
export const INTEREST_TEAM_REF = "interest-team";
/** Emails per run, to stay inside Resend's daily quota; the rest go out on the next run. */
const INTEREST_TEAM_MAX_PER_RUN = 80;

export async function runInterestTeams(db: Db, o: { teamIds?: string[]; now?: Date; maxEmails?: number } = {}) {
  const now = o.now ?? new Date();
  const today = todayISO();
  let q = db.from("teams")
    .select("id,name,description,requirements,capacity,created_at,owner_id,team_members(user_id),team_positions(title,skill_id,is_open),competitions(id,title,category,deadline,is_published,is_sample,eligibility_levels,min_year,max_year,competition_requirements(skill_id))")
    .eq("is_recruiting", true).not("competition_id", "is", null);
  if (o.teamIds) q = q.in("id", o.teamIds);
  else q = q.gte("created_at", new Date(now.getTime() - 60 * 86_400_000).toISOString());
  const { data: rows, error } = await q;
  if (error) throw new Error(`teams: ${error.message}`);
  const teams: InterestTeam[] = [];
  for (const t of rows ?? []) {
    const c = t.competitions;
    if (!c || !c.is_published || c.is_sample) continue;
    teams.push({
      id: t.id, name: t.name, owner_id: t.owner_id, member_ids: (t.team_members ?? []).map((m) => m.user_id), capacity: t.capacity,
      description: t.description, requirements: t.requirements, created_at: t.created_at,
      open_positions: (t.team_positions ?? []).filter((p) => p.is_open).map((p) => ({ title: p.title, skill_id: p.skill_id })),
      competition: {
        id: c.id, title: c.title, category: c.category, deadline: c.deadline, eligibility_levels: c.eligibility_levels ?? [],
        min_year: c.min_year, max_year: c.max_year, skill_ids: (c.competition_requirements ?? []).map((r) => r.skill_id),
      },
    });
  }
  if (!teams.length) return { teams: 0, recipients: 0, sent: 0, failed: 0 };

  const compIds = [...new Set(teams.map((t) => t.competition.id))];
  const teamIds = teams.map((t) => t.id);
  const recentSince = new Date(now.getTime() - INTEREST_TEAM_GAP_HOURS * 3_600_000).toISOString();
  const [recipientsAll, { data: skills }, { data: marks }, { data: compTeams }, { data: digestRows }, { data: savedRows }, { data: recentRows }] = await Promise.all([
    loadRecipients(db),
    db.from("skills").select("id,code,name_th,name_en"),
    db.from("competition_bookmarks").select("user_id,competition_id").in("competition_id", compIds),
    db.from("teams").select("competition_id,owner_id,team_members(user_id)").in("competition_id", compIds),
    db.from("email_digest_items").select("user_id,item_id").eq("item_type", "team").in("item_id", teamIds),
    db.from("email_log").select("user_id,ref").eq("kind", "saved_team").eq("status", "sent").in("ref", teamIds),
    db.from("email_log").select("user_id").eq("kind", "team_invitation").eq("ref", INTEREST_TEAM_REF).eq("status", "sent").gte("created_at", recentSince),
  ]);
  const addTo = (m: Map<string, Set<string>>, k: string, v: string) => { const s = m.get(k) ?? new Set<string>(); s.add(v); m.set(k, s); };
  const savers = new Map<string, Set<string>>();
  for (const b of marks ?? []) addTo(savers, b.competition_id, b.user_id);
  const hasTeamFor = new Map<string, Set<string>>();
  for (const t of compTeams ?? []) {
    if (!t.competition_id) continue;
    addTo(hasTeamFor, t.competition_id, t.owner_id);
    for (const m of t.team_members ?? []) addTo(hasTeamFor, t.competition_id, m.user_id);
  }
  const told = new Set<string>([
    ...(digestRows ?? []).map((r) => `${r.user_id}:${r.item_id}`),
    ...(savedRows ?? []).map((r) => `${r.user_id}:${r.ref}`),
  ]);
  const recent = new Set((recentRows ?? []).map((r) => r.user_id).filter((u): u is string => !!u));
  const recipients = recipientsAll.filter((r) => r.prefs.team_updates);

  const plan = planInterestTeams({ teams, students: recipients, skills: skills ?? [], today, savers, hasTeamFor, told, recent });
  const chosen = recipients.filter((r) => plan.has(r.id)).slice(0, o.maxEmails ?? INTEREST_TEAM_MAX_PER_RUN);
  if (!chosen.length) return { teams: teams.length, recipients: 0, sent: 0, failed: 0 };

  const msgs = chosen.map((r) => outgoing(r, "team_invitation", interestTeamEmail({
    ...common(r, "team_invitation"),
    items: plan.get(r.id)!.map(({ team: t, reason }) => ({
      teamId: t.id, team: t.name, competition: t.competition.title, deadline: t.competition.deadline, reason,
      requirements: t.requirements, positions: t.open_positions.map((p) => p.title),
      members: new Set([t.owner_id, ...t.member_ids]).size, capacity: t.capacity,
    })),
  })));
  const results = await sendMany(msgs);
  await log(db, chosen.map((r, i) => ({ user_id: r.id, kind: "team_invitation", ref: INTEREST_TEAM_REF, r: results[i] })));
  const delivered = chosen.flatMap((r, i) => (results[i].ok ? plan.get(r.id)!.map((m) => ({ user_id: r.id, item_type: "team", item_id: m.team.id })) : []));
  for (let i = 0; i < delivered.length; i += 500) await db.from("email_digest_items").upsert(delivered.slice(i, i + 500), { ignoreDuplicates: true });
  const sent = results.filter((r) => r.ok).length, failed = results.filter((r) => !r.ok && !("skipped" in r && r.skipped)).length;
  return { teams: teams.length, recipients: chosen.length, waiting: plan.size - chosen.length, sent, failed };
}

// ---------------------------------------------------------------------------
// 7. "ชวนเพื่อน" (evening cron; per student at most once every 45 days)
// ---------------------------------------------------------------------------
export async function runReferralInvites(db: Db, now = new Date()) {
  const today = todayISO();
  const recipients = await loadRecipients(db);
  // Migration 37 not run yet: the switch and the log kind are missing, so send nothing.
  if (recipients.length && !("referral_invites" in recipients[0].prefs)) return { skipped: "migration 20261206000037 not applied", sent: 0, failed: 0 };
  const optedIn = recipients.filter((r) => (r.prefs as Prefs & { referral_invites?: boolean }).referral_invites !== false);
  if (!optedIn.length) return { sent: 0, failed: 0, skipped: 0 };

  const loose = db as unknown as SupabaseClient;
  const [{ data: profiles, error: pe }, { data: refs, error: re }, { data: logRows, error: le }] = await Promise.all([
    db.from("profiles").select("id,public_handle,onboarding_completed_at").not("onboarding_completed_at", "is", null),
    loose.from("referrals").select("referrer_id").eq("status", "successful"),
    db.from("email_log").select("user_id,created_at").eq("kind", "referral_invite").eq("status", "sent")
      .gte("created_at", new Date(now.getTime() - (REFERRAL_INVITE_EVERY_DAYS + 1) * 86_400_000).toISOString()).order("created_at", { ascending: false }),
  ]);
  if (pe) throw new Error(`profiles: ${pe.message}`);
  if (re) throw new Error(`referrals: ${re.message}`);
  if (le) throw new Error(`email_log: ${le.message}`);
  const prof = new Map((profiles ?? []).map((p) => [p.id, p]));
  const successful = new Map<string, number>();
  for (const r of (refs ?? []) as { referrer_id: string }[]) successful.set(r.referrer_id, (successful.get(r.referrer_id) ?? 0) + 1);
  const lastSent = new Map<string, string>();
  for (const l of logRows ?? []) if (l.user_id && !lastSent.has(l.user_id)) lastSent.set(l.user_id, l.created_at);

  const byId = new Map(optedIn.map((r) => [r.id, r]));
  const plan = planReferralInvites(optedIn.map((r) => ({
    id: r.id, handle: prof.get(r.id)?.public_handle ?? null, onboardedAt: prof.get(r.id)?.onboarding_completed_at ?? null,
    successful: successful.get(r.id) ?? 0, lastSentAt: lastSent.get(r.id) ?? null,
  })), { now, badgeAt: REFERRAL_BADGE_AT });
  if (!plan.length) return { sent: 0, failed: 0, skipped: 0 };

  const to = plan.map((p) => byId.get(p.id)!);
  const msgs = plan.map((p, i) => outgoing(to[i], "referral_invite", referralInviteEmail({
    ...common(to[i], "referral_invite"), code: p.handle!, link: referralUrl(SITE_URL, p.handle!),
    successful: p.successful, points: p.successful * REFERRAL_POINTS, badgeAt: REFERRAL_BADGE_AT,
  })));
  const results = await sendMany(msgs);
  await log(db, to.map((r, i) => ({ user_id: r.id, kind: "referral_invite", ref: today, r: results[i] })));
  const sent = results.filter((r) => r.ok).length, failed = results.filter((r) => !r.ok && !("skipped" in r && r.skipped)).length;
  return { candidates: plan.length, sent, failed, skipped: results.length - sent - failed };
}

// ---------------------------------------------------------------------------
// 8. "ชวนกรอกพอร์ตโฟลิโอ" (daily cron; per student at most once every 14 days,
//    never once their portfolio is public)
// ---------------------------------------------------------------------------
export async function runPortfolioInvites(db: Db, now = new Date()) {
  const today = todayISO();
  const recipients = await loadRecipients(db);
  // Migration 41 not run yet: the switch and the log kind are missing, so send nothing.
  if (recipients.length && !("portfolio_invites" in recipients[0].prefs)) return { skipped: "migration 20261207000041 not applied", sent: 0, failed: 0 };
  const optedIn = recipients.filter((r) => (r.prefs as Prefs & { portfolio_invites?: boolean }).portfolio_invites !== false);
  if (!optedIn.length) return { sent: 0, failed: 0, skipped: 0 };

  const [{ data: profiles, error: pe }, { data: logRows, error: le }] = await Promise.all([
    db.from("profiles").select("id,portfolio_public,public_handle,is_discoverable,bio,onboarding_completed_at").not("onboarding_completed_at", "is", null),
    db.from("email_log").select("user_id,created_at").eq("kind", "portfolio_invite").eq("status", "sent")
      .gte("created_at", new Date(now.getTime() - (PORTFOLIO_INVITE_EVERY_DAYS + 1) * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(5000),
  ]);
  if (pe) throw new Error(`profiles: ${pe.message}`);
  if (le) throw new Error(`email_log: ${le.message}`);
  const prof = new Map((profiles ?? []).map((p) => [p.id, p]));
  const lastSent = new Map<string, string>();
  for (const l of logRows ?? []) if (l.user_id && !lastSent.has(l.user_id)) lastSent.set(l.user_id, l.created_at);

  const byId = new Map(optedIn.map((r) => [r.id, r]));
  const plan = planPortfolioInvites(optedIn.filter((r) => prof.has(r.id)).map((r) => {
    const p = prof.get(r.id)!;
    return { id: r.id, isPublic: isPortfolioPublic(p), onboardedAt: p.onboarding_completed_at, lastSentAt: lastSent.get(r.id) ?? null };
  }), { now });
  if (!plan.length) return { sent: 0, failed: 0, skipped: 0 };

  // How much each chosen student already has, so the email can say what is left.
  const ids = plan.map((p) => p.id);
  const items = new Map<string, number>();
  const tables = ["projects", "competition_entries", "achievements", "certificates"] as const;
  const counted = await Promise.all(tables.map((t) => db.from(t).select("user_id").in("user_id", ids).limit(10000)));
  for (const [i, { data, error }] of counted.entries()) {
    if (error) throw new Error(`${tables[i]}: ${error.message}`);
    for (const row of (data ?? []) as { user_id: string }[]) items.set(row.user_id, (items.get(row.user_id) ?? 0) + 1);
  }

  const to = plan.map((p) => byId.get(p.id)!);
  const msgs = plan.map((p, i) => {
    const pr = prof.get(p.id)!;
    return outgoing(to[i], "portfolio_invite", portfolioInviteEmail({
      ...common(to[i], "portfolio_invite"), items: items.get(p.id) ?? 0, hasBio: !!pr.bio?.trim(),
      hasHandle: !!pr.public_handle, switchOn: !!pr.portfolio_public, discoverable: !!pr.is_discoverable,
    }));
  });
  const results = await sendMany(msgs);
  await log(db, to.map((r, i) => ({ user_id: r.id, kind: "portfolio_invite", ref: today, r: results[i] })));
  const sent = results.filter((r) => r.ok).length, failed = results.filter((r) => !r.ok && !("skipped" in r && r.skipped)).length;
  return { candidates: plan.length, sent, failed, skipped: results.length - sent - failed };
}
