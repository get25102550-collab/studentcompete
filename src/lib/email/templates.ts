/**
 * HTML for the notification emails. Plain strings with inline styles and
 * tables, so they render in Gmail, Outlook and phone mail apps. Every value
 * that comes from a user or the database goes through esc().
 *
 * Colours follow the site: night navy header, pine buttons, yellow accent.
 */
import { categoryLabel } from "@/lib/options";
import { thDate } from "@/lib/format";
import type { Match, DigestCamp, DigestCompetition, DigestTeam } from "./matching";

const C = {
  night: "#0F212E", ink: "#0F171D", pine: "#3A7D46", yellow: "#FFEE00", page: "#EEF2F3",
  text: "#1D2A30", body: "#3C4B52", muted: "#66757C", line: "#E2E8EA", soft: "#F6F8F9",
};
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai','Segoe UI',Tahoma,Arial,sans-serif";

export type EmailKind = "announcement" | "daily_digest" | "team_invitation" | "assessment_reminder" | "team_reminder" | "saved_team" | "referral_invite" | "portfolio_invite";

/** What each preference switch is called, for the footer and the preferences page. */
export const KIND_LABEL: Record<EmailKind, string> = {
  announcement: "ประกาศจากทีมงาน",
  daily_digest: "สรุปงานแข่งและค่ายใหม่รายวัน",
  team_invitation: "คำเชิญเข้าทีมและทีมที่หาสมาชิก",
  assessment_reminder: "ชวนทำแบบประเมินรายสัปดาห์",
  team_reminder: "ชวนตั้งทีมสำหรับงานแข่งที่บันทึกไว้",
  saved_team: "ทีมใหม่ในงานแข่งที่บันทึกไว้",
  referral_invite: "ชวนเพื่อนมาใช้ StudentCompete",
  portfolio_invite: "ชวนกรอกและเปิดพอร์ตโฟลิโอสาธารณะ",
};

export type Rendered = { subject: string; html: string; text: string };

export function esc(s: string | null | undefined) {
  return (s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

/** Plain text with blank-line paragraphs → safe HTML paragraphs (links become clickable). */
export function paragraphs(text: string) {
  return text.trim().split(/\n{2,}/).map((para) => {
    const html = esc(para).replace(/\n/g, "<br>").replace(/https:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:${C.pine};">${u}</a>`);
    return `<p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:${C.body};">${html}</p>`;
  }).join("");
}

function button(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 4px;"><tr><td style="border-radius:8px;background:${C.pine};">
<a href="${esc(href)}" style="display:inline-block;padding:12px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${esc(label)}</a>
</td></tr></table>`;
}

function layout(o: { title: string; preheader: string; content: string; reason: string; prefsUrl: string; unsubscribeUrl: string }) {
  return `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.text};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};padding:28px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid ${C.line};">
<tr><td style="background:${C.night};padding:20px 28px;border-bottom:3px solid ${C.yellow};">
<span style="font-size:19px;font-weight:700;color:#ffffff;letter-spacing:.2px;">Student<span style="color:${C.yellow};">Compete</span></span>
</td></tr>
<tr><td style="padding:28px 28px 12px;">
<h1 style="margin:0 0 14px;font-size:21px;line-height:1.45;color:${C.night};">${esc(o.title)}</h1>
${o.content}
</td></tr>
<tr><td style="background:${C.soft};padding:18px 28px;border-top:1px solid ${C.line};">
<p style="margin:0 0 6px;font-size:12px;line-height:1.7;color:${C.muted};">${esc(o.reason)}</p>
<p style="margin:0;font-size:12px;line-height:1.7;color:${C.muted};"><a href="${esc(o.prefsUrl)}" style="color:${C.muted};">ตั้งค่าอีเมล</a> · <a href="${esc(o.unsubscribeUrl)}" style="color:${C.muted};">เลิกรับอีเมลประเภทนี้</a> · Manage email settings</p>
</td></tr>
</table>
<p style="margin:14px 0 0;font-size:11px;color:${C.muted};">StudentCompete · studentcompete.online · อีเมลนี้ส่งอัตโนมัติ กรุณาอย่าตอบกลับ</p>
</td></tr></table>
</body></html>`;
}

type Common = { name: string | null; siteUrl: string; prefsUrl: string; unsubscribeUrl: string };
const hello = (name: string | null) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:${C.body};">สวัสดี${name ? ` ${esc(name)}` : "ครับ/ค่ะ"}</p>`;
const textFooter = (c: Common) => `\n\n—\nตั้งค่าอีเมล: ${c.prefsUrl}\nเลิกรับอีเมลประเภทนี้: ${c.unsubscribeUrl}`;

function itemRow(o: { href: string; title: string; meta: string; reason: string }) {
  return `<tr><td style="padding:12px 0;border-top:1px solid ${C.line};">
<a href="${esc(o.href)}" style="font-size:15px;font-weight:600;color:${C.night};text-decoration:none;">${esc(o.title)}</a>
<div style="font-size:13px;line-height:1.6;color:${C.muted};margin-top:2px;">${esc(o.meta)}</div>
<div style="font-size:12px;line-height:1.6;color:${C.pine};margin-top:2px;">ตรงกับความสนใจ: ${esc(o.reason)}</div>
</td></tr>`;
}
function section(title: string, rows: string) {
  return `<h2 style="margin:18px 0 4px;font-size:16px;color:${C.night};">${esc(title)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>`;
}

// ---------------------------------------------------------------------------
// 1. Admin announcement
// ---------------------------------------------------------------------------
export function announcementEmail(c: Common & { subject: string; body: string; linkUrl?: string | null; linkLabel?: string | null }): Rendered {
  const content = hello(c.name) + paragraphs(c.body) + (c.linkUrl ? button(c.linkUrl, c.linkLabel || "ดูรายละเอียด") : "");
  return {
    subject: c.subject,
    html: layout({ title: c.subject, preheader: c.body.slice(0, 120), content, reason: `คุณได้รับอีเมลนี้เพราะเปิดรับ “${KIND_LABEL.announcement}” จาก StudentCompete`, prefsUrl: c.prefsUrl, unsubscribeUrl: c.unsubscribeUrl }),
    text: `${c.subject}\n\n${c.body}${c.linkUrl ? `\n\n${c.linkLabel || "ดูรายละเอียด"}: ${c.linkUrl}` : ""}${textFooter(c)}`,
  };
}

// ---------------------------------------------------------------------------
// 2 + 3b. Daily digest: new competitions, camps, and teams looking for members
// ---------------------------------------------------------------------------
export function digestEmail(c: Common & { competitions: Match<DigestCompetition>[]; camps: Match<DigestCamp>[]; teams: Match<DigestTeam>[] }): Rendered {
  const n = c.competitions.length + c.camps.length;
  const parts: string[] = [];
  if (c.competitions.length) parts.push(`งานแข่งใหม่ ${c.competitions.length} รายการ`);
  if (c.camps.length) parts.push(`ค่ายใหม่ ${c.camps.length} ค่าย`);
  if (c.teams.length) parts.push(`ทีมที่หาสมาชิก ${c.teams.length} ทีม`);
  const subject = n ? `${parts.join(" · ")} ที่ตรงกับความสนใจของคุณ` : `มี ${c.teams.length} ทีมกำลังหาสมาชิกที่ตรงกับความสนใจของคุณ`;
  const deadline = (d: string | null) => (d ? `ปิดรับ ${thDate(d)}` : "ไม่ระบุวันปิดรับ");

  let content = hello(c.name) + `<p style="margin:0 0 6px;font-size:15px;line-height:1.75;color:${C.body};">วันนี้มีรายการใหม่ที่ตรงกับความสนใจในโปรไฟล์ของคุณ</p>`;
  let text = `${subject}\n`;
  if (c.competitions.length) {
    content += section("งานแข่งขันใหม่", c.competitions.map(({ item, reason }) => itemRow({
      href: `${c.siteUrl}/competitions/${item.id}`, title: item.title, reason,
      meta: `${item.organizer} · ${categoryLabel(item.category)} · ${deadline(item.deadline)}`,
    })).join(""));
    text += `\nงานแข่งขันใหม่\n` + c.competitions.map(({ item }) => `- ${item.title} (${deadline(item.deadline)})\n  ${c.siteUrl}/competitions/${item.id}`).join("\n") + "\n";
  }
  if (c.camps.length) {
    content += section("ค่ายวิชาการใหม่", c.camps.map(({ item, reason }) => itemRow({
      href: `${c.siteUrl}/camps/${item.id}`, title: item.title, reason,
      meta: [item.organizer, item.category, deadline(item.deadline), item.fee === 0 ? "ฟรี" : item.fee ? `ค่าสมัคร ${item.fee.toLocaleString("th-TH")} บาท` : ""].filter(Boolean).join(" · "),
    })).join(""));
    text += `\nค่ายวิชาการใหม่\n` + c.camps.map(({ item }) => `- ${item.title} (${deadline(item.deadline)})\n  ${c.siteUrl}/camps/${item.id}`).join("\n") + "\n";
  }
  if (c.teams.length) {
    content += section("ทีมที่กำลังหาสมาชิก", c.teams.map(({ item, reason }) => itemRow({
      href: `${c.siteUrl}/teams/${item.id}`, title: item.name, reason,
      meta: [item.competition ? `แข่ง ${item.competition.title}` : "", item.open_positions.length ? `ต้องการ: ${item.open_positions.slice(0, 3).join(", ")}` : ""].filter(Boolean).join(" · ") || "เปิดรับสมาชิก",
    })).join(""));
    text += `\nทีมที่กำลังหาสมาชิก\n` + c.teams.map(({ item }) => `- ${item.name}\n  ${c.siteUrl}/teams/${item.id}`).join("\n") + "\n";
  }
  content += `<div style="height:10px"></div>` + button(`${c.siteUrl}/${n ? "competitions" : "teams"}`, n ? "ดูทั้งหมดในเว็บไซต์" : "ดูทีมทั้งหมด");
  return {
    subject,
    html: layout({ title: subject, preheader: parts.join(" · "), content, reason: `คุณได้รับอีเมลนี้เพราะเปิดรับ “${KIND_LABEL.daily_digest}” หรือ “${KIND_LABEL.team_invitation}” (ส่งไม่เกินวันละ 1 ฉบับ และเฉพาะวันที่มีรายการใหม่)`, prefsUrl: c.prefsUrl, unsubscribeUrl: c.unsubscribeUrl }),
    text: text + textFooter(c),
  };
}

// ---------------------------------------------------------------------------
// 3a. Team invitation (sent right away)
// ---------------------------------------------------------------------------
export function invitationEmail(c: Common & { inviter: string; team: string; competition: string | null; position: string | null; message: string | null }): Rendered {
  const subject = `${c.inviter} ชวนคุณเข้าร่วมทีม ${c.team}`;
  const facts = [
    ["ทีม", c.team], c.competition ? ["งานแข่ง", c.competition] : null, c.position ? ["ตำแหน่ง", c.position] : null,
  ].filter(Boolean) as [string, string][];
  const content = hello(c.name)
    + `<p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:${C.body};"><strong>${esc(c.inviter)}</strong> ส่งคำเชิญให้คุณเข้าร่วมทีม</p>`
    + `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px;">${facts.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;font-size:14px;color:${C.muted};">${k}</td><td style="padding:3px 0;font-size:14px;font-weight:600;color:${C.text};">${esc(v)}</td></tr>`).join("")}</table>`
    + (c.message ? `<div style="margin:0 0 16px;padding:12px 16px;background:${C.soft};border-left:3px solid ${C.pine};border-radius:6px;font-size:14px;line-height:1.7;color:${C.body};">${esc(c.message).replace(/\n/g, "<br>")}</div>` : "")
    + button(`${c.siteUrl}/teams/invitations`, "ดูคำเชิญและตอบรับ")
    + `<p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:${C.muted};">คุณตอบรับหรือปฏิเสธได้ในหน้าคำเชิญ ถ้าไม่สนใจก็ไม่ต้องทำอะไร</p>`;
  return {
    subject,
    html: layout({ title: subject, preheader: c.message?.slice(0, 120) || `คำเชิญเข้าร่วมทีม ${c.team}`, content, reason: `คุณได้รับอีเมลนี้เพราะเปิดรับ “${KIND_LABEL.team_invitation}”`, prefsUrl: c.prefsUrl, unsubscribeUrl: c.unsubscribeUrl }),
    text: `${subject}\n\n${facts.map(([k, v]) => `${k}: ${v}`).join("\n")}${c.message ? `\n\n“${c.message}”` : ""}\n\nดูคำเชิญ: ${c.siteUrl}/teams/invitations${textFooter(c)}`,
  };
}

// ---------------------------------------------------------------------------
// 4. Weekly assessment reminder
// ---------------------------------------------------------------------------
export function reminderEmail(c: Common & { skills: { id: number; name: string; retake: boolean; because: string }[]; assessedCount: number }): Rendered {
  const subject = c.skills.length ? `สัปดาห์นี้ลองวัดระดับ “${c.skills[0].name}” ไหม?` : "สัปดาห์นี้มาวัดระดับทักษะกันไหม?";
  const intro = c.assessedCount
    ? `คุณประเมินทักษะไปแล้ว ${c.assessedCount} ทักษะ ทำเพิ่มอีกนิดเพื่อให้ระบบแนะนำงานแข่งและเพื่อนร่วมทีมได้แม่นขึ้น`
    : "แบบประเมินช่วยให้รู้ระดับทักษะจริงของคุณ และทำให้ระบบแนะนำงานแข่งที่พร้อมลงสนามได้ตรงขึ้น ใช้เวลาประมาณ 10–15 นาที";
  const rows = c.skills.map((s) => `<tr><td style="padding:10px 0;border-top:1px solid ${C.line};">
<a href="${esc(`${c.siteUrl}/assessments/skill/${s.id}`)}" style="font-size:15px;font-weight:600;color:${C.night};text-decoration:none;">${esc(s.name)}</a>
<div style="font-size:12px;line-height:1.6;color:${C.pine};margin-top:2px;">${s.retake ? "ผลเดิมเกิน 3 เดือนแล้ว ลองวัดใหม่ดู · " : ""}เกี่ยวกับ: ${esc(s.because)}</div></td></tr>`).join("");
  const content = hello(c.name) + `<p style="margin:0 0 6px;font-size:15px;line-height:1.75;color:${C.body};">${esc(intro)}</p>`
    + (rows ? section("ทักษะที่แนะนำสำหรับคุณ", rows) : "")
    + `<div style="height:12px"></div>` + button(`${c.siteUrl}/assessments`, "เริ่มทำแบบประเมิน");
  return {
    subject,
    html: layout({ title: subject, preheader: intro, content, reason: `คุณได้รับอีเมลนี้เพราะเปิดรับ “${KIND_LABEL.assessment_reminder}” (สัปดาห์ละไม่เกิน 1 ฉบับ)`, prefsUrl: c.prefsUrl, unsubscribeUrl: c.unsubscribeUrl }),
    text: `${subject}\n\n${intro}\n${c.skills.map((s) => `- ${s.name}: ${c.siteUrl}/assessments/skill/${s.id}`).join("\n")}\n\nเริ่มทำแบบประเมิน: ${c.siteUrl}/assessments${textFooter(c)}`,
  };
}

// ---------------------------------------------------------------------------
// 5. Saved competition, no team yet: an invitation to form or join a team (afternoon, every ~10 days)
// ---------------------------------------------------------------------------
export type ReminderItem = {
  id: string; title: string; deadline: string | null;
  /** last call: the deadline is within a week */
  final: boolean;
  /** teams for this competition that are still recruiting */
  openTeams: number;
};

export function teamReminderEmail(c: Common & { items: ReminderItem[] }): Rendered {
  const first = c.items[0];
  const urgent = c.items.some((i) => i.final);
  const subject = c.items.length === 1
    ? `${urgent ? "ใกล้ปิดรับแล้ว · " : ""}มาหาเพื่อนร่วมทีมสำหรับ “${first.title}” กัน`
    : `${urgent ? "ใกล้ปิดรับแล้ว · " : ""}มาหาเพื่อนร่วมทีมสำหรับ ${c.items.length} งานแข่งที่คุณสนใจกัน`;
  const deadline = (d: string | null) => (d ? `ปิดรับ ${thDate(d)}` : "ไม่ระบุวันปิดรับ");
  const teamsLine = (n: number) => (n ? `มี ${n} ทีมกำลังรอสมาชิกอย่างคุณอยู่` : "ยังไม่มีใครตั้งทีม มาเป็นคนแรกที่ชวนเพื่อนกันเถอะ");
  const rows = c.items.map((i) => `<tr><td style="padding:12px 0;border-top:1px solid ${C.line};">
<a href="${esc(`${c.siteUrl}/competitions/${i.id}`)}" style="font-size:15px;font-weight:600;color:${C.night};text-decoration:none;">${esc(i.title)}</a>
<div style="font-size:13px;line-height:1.6;color:${i.final ? "#B4441C" : C.muted};margin-top:2px;">${esc(deadline(i.deadline))}${i.final ? " · เหลือไม่ถึง 7 วันแล้ว" : ""}</div>
<div style="font-size:13px;line-height:1.6;margin-top:6px;"><a href="${esc(`${c.siteUrl}/teams?competition=${i.id}`)}" style="color:${C.pine};font-weight:600;">${esc(teamsLine(i.openTeams))} →</a></div>
</td></tr>`).join("");
  const intro = "งานแข่งที่คุณบันทึกไว้ยังเปิดรับอยู่นะ การมีเพื่อนร่วมทีมที่เก่งกันคนละด้านช่วยให้ไปได้ไกลขึ้นเยอะ ลองตั้งทีมของคุณเองแล้วชวนเพื่อน ๆ มาแข่งด้วยกัน หรือแวะดูทีมที่กำลังหาสมาชิกอยู่ก็ได้";
  const content = hello(c.name) + `<p style="margin:0 0 6px;font-size:15px;line-height:1.75;color:${C.body};">${esc(intro)}</p>`
    + section(c.items.length === 1 ? "งานแข่งที่คุณสนใจ" : `งานแข่งที่คุณสนใจ (${c.items.length})`, rows)
    + `<div style="height:12px"></div>` + button(`${c.siteUrl}/teams/new${c.items.length === 1 ? `?competition=${first.id}` : ""}`, "ตั้งทีมและชวนเพื่อน")
    + `<p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:${C.muted};">ถ้ามีคนตั้งทีมสำหรับงานที่คุณบันทึกไว้ เราจะรีบบอกคุณทันที ขอให้สนุกกับการแข่งขันนะ!</p>`;
  return {
    subject,
    html: layout({ title: subject, preheader: intro, content, reason: `คุณได้รับอีเมลนี้เพราะบันทึกงานแข่งไว้และเปิดรับ “${KIND_LABEL.team_reminder}” (ส่งไม่เกิน 1 ฉบับทุก 10 วัน)`, prefsUrl: c.prefsUrl, unsubscribeUrl: c.unsubscribeUrl }),
    text: `${subject}\n\n${intro}\n\n${c.items.map((i) => `- ${i.title} (${deadline(i.deadline)}) · ${teamsLine(i.openTeams)}\n  ${c.siteUrl}/teams?competition=${i.id}`).join("\n")}\n\nตั้งทีมและชวนเพื่อน: ${c.siteUrl}/teams/new${textFooter(c)}`,
  };
}

// ---------------------------------------------------------------------------
// 6. Someone created a team for a competition the student saved (sent right away)
// ---------------------------------------------------------------------------
export type TeamQualification = {
  title: string;
  /** e.g. "Python ระดับปานกลางขึ้นไป" */
  skill: string | null;
  description: string | null;
  /** true / false when the student has an assessed level to compare, null when unknown */
  fits: boolean | null;
  /** the student's own level, e.g. "พื้นฐาน" or "ยังไม่ได้ประเมิน" */
  yours: string | null;
};

export function savedTeamEmail(c: Common & {
  teamId: string; team: string; leader: string; competition: string; description: string | null;
  requirements: string | null; positions: TeamQualification[]; members: number; capacity: number;
}): Rendered {
  const hasQual = !!c.requirements?.trim() || c.positions.length > 0;
  const subject = `มีคนตั้งทีมสำหรับ “${c.competition}” แล้ว สนใจเข้าร่วมไหม?`;
  const facts: [string, string][] = [["ทีม", c.team], ["หัวหน้าทีม", c.leader], ["งานแข่ง", c.competition], ["สมาชิก", `${c.members}/${c.capacity} คน`]];
  const box = (inner: string) => `<div style="margin:0 0 16px;padding:14px 16px;background:${C.soft};border-left:3px solid ${C.pine};border-radius:6px;">${inner}</div>`;
  const p = (t: string, extra = "") => `<p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:${C.body};${extra}">${t}</p>`;

  let content = hello(c.name)
    + p(`<strong>${esc(c.leader)}</strong> เพิ่งตั้งทีมสำหรับงานแข่งที่คุณบันทึกไว้ คุณสนใจเข้าร่วมทีมนี้ไหม?`)
    + `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px;">${facts.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;font-size:14px;color:${C.muted};">${k}</td><td style="padding:3px 0;font-size:14px;font-weight:600;color:${C.text};">${esc(v)}</td></tr>`).join("")}</table>`
    + (c.description ? box(`<div style="font-size:14px;line-height:1.7;color:${C.body};">${esc(c.description).replace(/\n/g, "<br>")}</div>`) : "");
  let text = `${subject}\n\n${facts.map(([k, v]) => `${k}: ${v}`).join("\n")}${c.description ? `\n\n${c.description}` : ""}\n`;

  if (hasQual) {
    content += `<h2 style="margin:18px 0 6px;font-size:16px;color:${C.night};">คุณสมบัติที่หัวหน้าทีมต้องการ</h2>`
      + p("อ่านคุณสมบัติด้านล่างก่อน แล้วค่อยส่งคำขอเข้าร่วม ถ้าตรงกับคุณ", `font-size:14px;color:${C.muted};margin-bottom:10px;`);
    if (c.requirements?.trim()) content += box(`<div style="font-size:14px;line-height:1.7;color:${C.body};">${esc(c.requirements.trim()).replace(/\n/g, "<br>")}</div>`);
    if (c.positions.length) {
      content += `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${c.positions.map((q) => {
        const fit = q.fits === true ? `<span style="color:${C.pine};font-weight:600;">✓ ระดับของคุณถึงเกณฑ์</span>`
          : q.fits === false ? `<span style="color:#B4441C;">ระดับของคุณ: ${esc(q.yours)}</span>` : "";
        return `<tr><td style="padding:10px 0;border-top:1px solid ${C.line};">
<div style="font-size:15px;font-weight:600;color:${C.night};">${esc(q.title)}</div>
${q.skill ? `<div style="font-size:13px;line-height:1.6;color:${C.body};margin-top:2px;">ต้องการ ${esc(q.skill)}</div>` : ""}
${q.description ? `<div style="font-size:13px;line-height:1.6;color:${C.muted};margin-top:2px;">${esc(q.description)}</div>` : ""}
${fit ? `<div style="font-size:12px;line-height:1.6;margin-top:4px;">${fit}</div>` : ""}
</td></tr>`;
      }).join("")}</table><div style="height:6px"></div>`;
    }
    text += `\nคุณสมบัติที่หัวหน้าทีมต้องการ\n${c.requirements?.trim() ? `${c.requirements.trim()}\n` : ""}${c.positions.map((q) => `- ${q.title}${q.skill ? ` (ต้องการ ${q.skill})` : ""}${q.description ? `: ${q.description}` : ""}`).join("\n")}\n`;
  }

  content += button(`${c.siteUrl}/teams/${c.teamId}`, hasQual ? "ดูคุณสมบัติและขอเข้าร่วม" : "ดูทีมและขอเข้าร่วม")
    + `<p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:${C.muted};">ถ้าไม่สนใจก็ไม่ต้องทำอะไร หรือจะตั้งทีมของคุณเองก็ได้</p>`;
  return {
    subject,
    html: layout({ title: subject, preheader: `${c.leader} ตั้งทีม ${c.team}${hasQual ? " · ดูคุณสมบัติที่ต้องการ" : ""}`, content, reason: `คุณได้รับอีเมลนี้เพราะบันทึก “${c.competition}” ไว้และเปิดรับ “${KIND_LABEL.saved_team}”`, prefsUrl: c.prefsUrl, unsubscribeUrl: c.unsubscribeUrl }),
    text: `${text}\nดูทีมและขอเข้าร่วม: ${c.siteUrl}/teams/${c.teamId}${textFooter(c)}`,
  };
}

// ---------------------------------------------------------------------------
// 6b. A team is recruiting for a competition that matches the student's interests
// ---------------------------------------------------------------------------
export type InterestTeamItem = {
  teamId: string; team: string; competition: string; deadline: string | null; reason: string;
  requirements: string | null; positions: string[]; members: number; capacity: number;
};
export function interestTeamEmail(c: Common & { items: InterestTeamItem[] }): Rendered {
  const one = c.items.length === 1 ? c.items[0] : null;
  const subject = one
    ? `มีทีมเปิดรับสมาชิกใน “${one.competition}” ที่ตรงกับความสนใจของคุณ`
    : `มี ${c.items.length} ทีมเปิดรับสมาชิกในงานแข่งที่ตรงกับความสนใจของคุณ`;
  const deadline = (d: string | null) => (d ? `ปิดรับสมัคร ${thDate(d)}` : "");
  const meta = (i: InterestTeamItem) => [
    `แข่ง ${i.competition}`, `สมาชิก ${i.members}/${i.capacity} คน`, deadline(i.deadline),
  ].filter(Boolean).join(" · ");
  const wants = (i: InterestTeamItem) => [
    i.positions.length ? `ตำแหน่งที่เปิด: ${i.positions.slice(0, 3).join(", ")}` : "",
    i.requirements?.trim() ? `คุณสมบัติ: ${i.requirements.trim().replace(/\s+/g, " ").slice(0, 140)}${i.requirements.trim().length > 140 ? "…" : ""}` : "",
  ].filter(Boolean);
  const rows = c.items.map((i) => `<tr><td style="padding:12px 0;border-top:1px solid ${C.line};">
<a href="${esc(`${c.siteUrl}/teams/${i.teamId}`)}" style="font-size:15px;font-weight:600;color:${C.night};text-decoration:none;">${esc(i.team)}</a>
<div style="font-size:13px;line-height:1.6;color:${C.muted};margin-top:2px;">${esc(meta(i))}</div>
${wants(i).map((w) => `<div style="font-size:13px;line-height:1.6;color:${C.body};margin-top:2px;">${esc(w)}</div>`).join("")}
<div style="font-size:12px;line-height:1.6;color:${C.pine};margin-top:2px;">ตรงกับความสนใจ: ${esc(i.reason)}</div>
</td></tr>`).join("");
  const intro = one
    ? `มีคนตั้งทีมและกำลังหาสมาชิกสำหรับงานแข่งที่ตรงกับความสนใจในโปรไฟล์ของคุณ ลองดูว่าทีมนี้ต้องการคนแบบไหน แล้วขอเข้าร่วมได้เลย`
    : `มีหลายทีมกำลังหาสมาชิกสำหรับงานแข่งที่ตรงกับความสนใจในโปรไฟล์ของคุณ ลองดูว่าแต่ละทีมต้องการคนแบบไหน แล้วขอเข้าร่วมทีมที่ใช่`;
  const content = hello(c.name)
    + `<p style="margin:0 0 6px;font-size:15px;line-height:1.75;color:${C.body};">${esc(intro)}</p>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table><div style="height:10px"></div>`
    + button(one ? `${c.siteUrl}/teams/${one.teamId}` : `${c.siteUrl}/teams`, one ? "ดูทีมและขอเข้าร่วม" : "ดูทีมทั้งหมด")
    + `<p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:${C.muted};">ถ้าไม่สนใจก็ไม่ต้องทำอะไร หรือจะตั้งทีมของคุณเองก็ได้</p>`;
  const text = `${subject}\n\n${intro}\n\n${c.items.map((i) => `- ${i.team} (${meta(i)})${wants(i).map((w) => `\n  ${w}`).join("")}\n  ${c.siteUrl}/teams/${i.teamId}`).join("\n")}\n`;
  return {
    subject,
    html: layout({ title: subject, preheader: one ? `${one.team} · ${one.competition}` : c.items.map((i) => i.team).join(" · "), content, reason: `คุณได้รับอีเมลนี้เพราะเปิดรับ “${KIND_LABEL.team_invitation}” และงานแข่งตรงกับความสนใจในโปรไฟล์ของคุณ`, prefsUrl: c.prefsUrl, unsubscribeUrl: c.unsubscribeUrl }),
    text: text + textFooter(c),
  };
}

// ---------------------------------------------------------------------------
// 7. Invite your friends (occasional, at most once every 45 days)
// ---------------------------------------------------------------------------
export function referralInviteEmail(c: Common & { link: string; code: string; successful: number; points: number; badgeAt: number }): Rendered {
  const subject = c.successful > 0
    ? `ชวนเพื่อนอีก ${Math.max(c.badgeAt - c.successful, 1)} คน รับ Referral Badge`
    : "ชวนเพื่อนมาใช้ StudentCompete ด้วยกันไหม?";
  const p = (t: string, extra = "") => `<p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:${C.body};${extra}">${t}</p>`;
  const intro = "มีเพื่อนที่ชอบแข่งขัน หาทีม หรืออยากพัฒนาทักษะเหมือนคุณไหม? ชวนเขามาใช้ StudentCompete ด้วยกันสิ จะได้หาเพื่อนร่วมทีมและเตรียมตัวแข่งไปพร้อมกัน";
  const progress = c.successful > 0
    ? `ตอนนี้คุณชวนเพื่อนสำเร็จแล้ว ${c.successful} จาก ${c.badgeAt} คน และได้ ${c.points} Referral Points แล้ว ชวนอีก ${Math.max(c.badgeAt - c.successful, 0)} คนก็จะได้รับ Referral Badge`
    : null;
  const box = `<div style="margin:0 0 16px;padding:14px 16px;background:${C.soft};border-left:3px solid ${C.pine};border-radius:6px;">
<div style="font-size:13px;color:${C.muted};">ลิงก์ชวนเพื่อนของคุณ</div>
<div style="font-size:14px;line-height:1.6;margin:2px 0 10px;word-break:break-all;"><a href="${esc(c.link)}" style="color:${C.pine};font-weight:600;">${esc(c.link)}</a></div>
<div style="font-size:13px;color:${C.muted};">หรือให้เพื่อนกรอกรหัสแนะนำในหน้าสมัคร</div>
<div style="font-size:18px;font-weight:700;letter-spacing:.5px;color:${C.night};margin-top:2px;">${esc(c.code)}</div>
</div>`;
  const rewards = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px;">
<tr><td style="padding:3px 10px 3px 0;font-size:14px;color:${C.pine};font-weight:700;vertical-align:top;">50</td><td style="padding:3px 0;font-size:14px;line-height:1.6;color:${C.body};">Referral Points ต่อเพื่อน 1 คนที่สมัครและยืนยันอีเมลสำเร็จ</td></tr>
<tr><td style="padding:3px 10px 3px 0;font-size:14px;color:${C.pine};font-weight:700;vertical-align:top;">${c.badgeAt}</td><td style="padding:3px 0;font-size:14px;line-height:1.6;color:${C.body};">ชวนสำเร็จครบ ${c.badgeAt} คน รับ Referral Badge ไว้โชว์ในโปรไฟล์และพอร์ตโฟลิโอ</td></tr>
</table>`;
  const content = hello(c.name) + p(esc(intro)) + (progress ? p(esc(progress), `font-weight:600;color:${C.night};`) : "")
    + box + rewards
    + button(`${c.siteUrl}/referrals`, "เปิดหน้าชวนเพื่อน")
    + `<p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:${C.muted};">เพียงส่งลิงก์ให้เพื่อน ระบบจะบันทึกการแนะนำให้อัตโนมัติ และเมื่อ StudentCompete เติบโตขึ้น เรามีแผนจะเพิ่มสิทธิพิเศษสำหรับคนที่ช่วยชวนเพื่อนด้วย</p>`;
  return {
    subject,
    html: layout({ title: subject, preheader: progress ?? intro, content, reason: `คุณได้รับอีเมลนี้เพราะเปิดรับ “${KIND_LABEL.referral_invite}” (ส่งนาน ๆ ครั้ง ไม่เกิน 1 ฉบับทุก 45 วัน)`, prefsUrl: c.prefsUrl, unsubscribeUrl: c.unsubscribeUrl }),
    text: `${subject}\n\n${intro}${progress ? `\n\n${progress}` : ""}\n\nลิงก์ชวนเพื่อน: ${c.link}\nรหัสแนะนำ: ${c.code}\n\n- 50 Referral Points ต่อเพื่อน 1 คนที่สมัครและยืนยันอีเมลสำเร็จ\n- ชวนสำเร็จครบ ${c.badgeAt} คน รับ Referral Badge\n\nหน้าชวนเพื่อน: ${c.siteUrl}/referrals${textFooter(c)}`,
  };
}

// ---------------------------------------------------------------------------
// 8. Fill in your portfolio and make it public (every 2 weeks, until public)
// ---------------------------------------------------------------------------
export type PortfolioState = { items: number; hasBio: boolean; hasHandle: boolean; switchOn?: boolean; discoverable: boolean };

export function portfolioInviteEmail(c: Common & PortfolioState): Rendered {
  const empty = c.items === 0;
  const subject = empty
    ? "เริ่มกรอกพอร์ตโฟลิโอ ให้คนเห็นผลงานและชวนคุณเข้าทีม"
    : "เปิดพอร์ตโฟลิโอสาธารณะ ให้คนเห็นผลงานและชวนคุณเข้าทีม";
  const p = (t: string, extra = "") => `<p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:${C.body};${extra}">${t}</p>`;
  const intro = empty
    ? "พอร์ตโฟลิโอของคุณยังว่างอยู่ ลองเพิ่มโครงงาน งานแข่ง หรือใบประกาศที่เคยทำไว้ แล้วเปิดเป็นสาธารณะ เพื่อนที่กำลังหาสมาชิกจะได้เห็นว่าคุณถนัดอะไร และชวนคุณเข้าทีมได้ง่ายขึ้น"
    : `พอร์ตโฟลิโอของคุณมีผลงานแล้ว ${c.items} รายการ แต่ตอนนี้ยังเป็นส่วนตัว มีเพียงคุณที่เห็น เปิดเป็นสาธารณะเพื่อให้เพื่อนที่กำลังหาสมาชิกเห็นผลงานของคุณและชวนคุณเข้าทีมได้`;
  const steps: { done: boolean; title: string; hint: string }[] = [
    { done: c.hasBio, title: "เขียนแนะนำตัวสั้น ๆ ในโปรไฟล์", hint: "บอกว่าคุณถนัดอะไร สนใจงานแข่งแบบไหน" },
    { done: !empty, title: "เพิ่มผลงานในพอร์ตโฟลิโอ", hint: "โครงงาน งานแข่ง สอบแข่งขัน หรือใบประกาศ อัปโหลดไฟล์พอร์ตเดิมให้ AI ช่วยกรอกก็ได้" },
    ...(c.hasHandle ? [] : [{ done: false, title: "ใส่ชื่อภาษาอังกฤษในโปรไฟล์", hint: "ระบบจะสร้างลิงก์พอร์ตโฟลิโอของคุณให้อัตโนมัติ" }]),
    { done: !!c.switchOn && c.hasHandle, title: "เปิดพอร์ตโฟลิโอสาธารณะ", hint: "ที่หน้าตั้งค่า > ความเป็นส่วนตัว คนอื่นจะเห็นเฉพาะรายการที่คุณเลือกแสดงเท่านั้น" },
    { done: c.discoverable, title: "ให้นักเรียนคนอื่นค้นหาโปรไฟล์ของคุณได้", hint: "เพื่อให้คุณขึ้นในหน้าหาเพื่อนร่วมทีม" },
  ];
  const mark = (done: boolean) => done
    ? `<span style="display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:10px;background:${C.pine};color:#ffffff;font-size:12px;font-weight:700;">&#10003;</span>`
    : `<span style="display:inline-block;width:18px;height:18px;border-radius:10px;border:1px solid ${C.muted};"></span>`;
  const list = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;background:${C.soft};border-left:3px solid ${C.pine};border-radius:6px;">
${steps.map((s) => `<tr><td style="padding:10px 0 10px 14px;width:24px;vertical-align:top;">${mark(s.done)}</td><td style="padding:9px 14px 9px 10px;">
<div style="font-size:14px;line-height:1.5;font-weight:600;color:${s.done ? C.muted : C.night};${s.done ? "text-decoration:line-through;" : ""}">${esc(s.title)}</div>
<div style="font-size:13px;line-height:1.6;color:${C.muted};">${esc(s.hint)}</div></td></tr>`).join("")}
</table>`;
  const target = empty ? `${c.siteUrl}/portfolio` : `${c.siteUrl}/settings#privacy`;
  const label = empty ? "เริ่มกรอกพอร์ตโฟลิโอ" : "เปิดพอร์ตโฟลิโอสาธารณะ";
  const second = empty
    ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:${C.muted};">กรอกเสร็จแล้ว <a href="${esc(`${c.siteUrl}/settings#privacy`)}" style="color:${C.pine};">เปิดเป็นสาธารณะได้ที่หน้าตั้งค่า</a> เมื่อเปิดแล้วเราจะไม่ส่งอีเมลนี้อีก</p>`
    : `<p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:${C.muted};">อยากเพิ่มผลงานก่อน? <a href="${esc(`${c.siteUrl}/portfolio`)}" style="color:${C.pine};">ไปที่พอร์ตโฟลิโอ</a> เมื่อเปิดเป็นสาธารณะแล้วเราจะไม่ส่งอีเมลนี้อีก</p>`;
  const content = hello(c.name) + p(esc(intro)) + list + button(target, label) + second;
  const textSteps = steps.map((s) => `${s.done ? "[x]" : "[ ]"} ${s.title} (${s.hint})`).join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: intro, content, reason: `คุณได้รับอีเมลนี้เพราะเปิดรับ “${KIND_LABEL.portfolio_invite}” (ไม่เกิน 1 ฉบับทุก 2 สัปดาห์ และหยุดส่งเมื่อพอร์ตโฟลิโอเป็นสาธารณะแล้ว)`, prefsUrl: c.prefsUrl, unsubscribeUrl: c.unsubscribeUrl }),
    text: `${subject}\n\n${intro}\n\n${textSteps}\n\n${label}: ${target}\nพอร์ตโฟลิโอ: ${c.siteUrl}/portfolio${textFooter(c)}`,
  };
}
