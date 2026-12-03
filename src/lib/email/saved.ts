/**
 * Pure rules for the two "saved competition" emails, kept free of I/O so they
 * can be unit tested.
 *
 *   team_reminder  a student saved a competition and still has no team for it:
 *                  remind once (the first morning after saving) and once more
 *                  when the deadline is 7 days away or less.
 *   saved_team     someone created a recruiting team for a competition the
 *                  student saved: tell them right away, with the leader's
 *                  qualifications and whether the student's level fits.
 */
import { levelName, type LevelState } from "@/lib/domain/levels";
import type { ReminderItem, TeamQualification } from "./templates";

export const FINAL_REMINDER_DAYS = 7;

export type SavedCompetition = { id: string; title: string; deadline: string | null };
export type Bookmark = { user_id: string; competition_id: string; created_at: string };

/** log ref for a reminder: first nudge, then a last call near the deadline */
export const reminderRef = (competitionId: string, final: boolean) => (final ? `${competitionId}:final` : competitionId);

/** Whole days from `today` (YYYY-MM-DD) to `deadline` (YYYY-MM-DD). */
export function daysUntil(deadline: string, today: string) {
  return Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/**
 * Which saved competitions each student should be reminded about today.
 * `inTeam` holds "userId:competitionId" for students who already own or belong
 * to a team for that competition; `sent` holds "userId:ref" already emailed.
 */
export function planReminders(o: {
  bookmarks: Bookmark[];
  competitions: Map<string, SavedCompetition>;
  inTeam: Set<string>;
  sent: Set<string>;
  openTeams: Map<string, number>;
  today: string;
  /** bookmarks newer than this are left for the next run (give the student a day to act) */
  savedBefore: string;
  max?: number;
}): Map<string, (ReminderItem & { ref: string })[]> {
  const out = new Map<string, (ReminderItem & { ref: string })[]>();
  for (const b of o.bookmarks) {
    const c = o.competitions.get(b.competition_id);
    if (!c) continue;
    if (c.deadline && c.deadline < o.today) continue;
    if (o.inTeam.has(`${b.user_id}:${c.id}`)) continue;
    const final = !!c.deadline && daysUntil(c.deadline, o.today) <= FINAL_REMINDER_DAYS;
    let ref: string;
    if (final) {
      ref = reminderRef(c.id, true);
      if (o.sent.has(`${b.user_id}:${ref}`)) continue;
    } else {
      ref = reminderRef(c.id, false);
      if (o.sent.has(`${b.user_id}:${ref}`) || b.created_at > o.savedBefore) continue;
    }
    const list = out.get(b.user_id) ?? [];
    list.push({ id: c.id, title: c.title, deadline: c.deadline, final, openTeams: o.openTeams.get(c.id) ?? 0, ref });
    out.set(b.user_id, list);
  }
  const max = o.max ?? 5;
  for (const [uid, list] of out) {
    // closest deadline first; no deadline last
    list.sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
    out.set(uid, list.slice(0, max));
  }
  return out;
}

export type Position = { title: string; skill_id: number | null; min_level: number | null; description: string | null };

/** The leader's open positions, phrased for one student (with a fit check when a skill level is set). */
export function qualificationsFor(positions: Position[], skillNames: Map<number, string>, levels: Map<number, LevelState>): TeamQualification[] {
  return positions.map((p) => {
    if (p.skill_id == null) return { title: p.title, skill: null, description: p.description, fits: null, yours: null };
    const min = (p.min_level ?? 1) as 1 | 2 | 3 | 4;
    const mine = levels.get(p.skill_id) ?? "none";
    const name = skillNames.get(p.skill_id) ?? "ทักษะที่กำหนด";
    return {
      title: p.title, skill: `${name} ระดับ${levelName(min)}ขึ้นไป`, description: p.description,
      fits: typeof mine === "number" ? mine >= min : false, yours: levelName(mine),
    };
  });
}
