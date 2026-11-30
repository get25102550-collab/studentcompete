export type NavLeaf = { href: string; label: string };
export type NavNode = { id: string; label: string; icon: string; href?: string; children?: NavLeaf[] };

export const NAV: NavNode[] = [
  { id: "dashboard", label: "แดชบอร์ด", icon: "dashboard", href: "/dashboard" },
  { id: "explore", label: "สำรวจ", icon: "compass", children: [
    { href: "/competitions", label: "ค้นหาการแข่งขัน" },
    { href: "/competitions/matches", label: "AI จับคู่การแข่งขัน" },
    { href: "/learn", label: "แหล่งเรียนรู้" },
  ] },
  { id: "development", label: "การพัฒนาของฉัน", icon: "sprout", children: [
    { href: "/profile", label: "โปรไฟล์นักเรียน" },
    { href: "/assessments", label: "แบบประเมินทักษะ" },
    { href: "/skills", label: "รายงานทักษะ" },
    { href: "/learning-path", label: "เส้นทางการเรียนรู้" },
    { href: "/growth", label: "ติดตามการเติบโต" },
  ] },
  { id: "teams", label: "ทีมและพื้นที่ทำงาน", icon: "users", children: [
    { href: "/teams", label: "หาทีม" },
    { href: "/teams/teammates", label: "หาเพื่อนร่วมทีม" },
    { href: "/teams/mine", label: "ทีมของฉัน" },
    { href: "/teams/invitations", label: "คำเชิญและคำขอ" },
  ] },
  { id: "portfolio", label: "พอร์ตโฟลิโอ", icon: "briefcase", children: [
    { href: "/portfolio", label: "ภาพรวมและการเผยแพร่" },
    { href: "/portfolio/projects", label: "โครงการ" },
    { href: "/portfolio/history", label: "ประวัติการแข่งขัน" },
    { href: "/portfolio/achievements", label: "รางวัลและความสำเร็จ" },
    { href: "/portfolio/certificates", label: "ใบประกาศ" },
    { href: "/portfolio/evidence", label: "หลักฐานทักษะ" },
    { href: "/portfolio/import", label: "นำเข้าจากไฟล์ (AI)" },
  ] },
];

export const MOBILE_NAV = [
  { id: "dashboard", label: "หน้าหลัก", icon: "dashboard", href: "/dashboard" },
  { id: "explore", label: "สำรวจ", icon: "compass", href: "/competitions" },
  { id: "development", label: "พัฒนา", icon: "sprout", href: "/skills" },
  { id: "teams", label: "ทีม", icon: "users", href: "/teams/mine" },
  { id: "portfolio", label: "พอร์ต", icon: "briefcase", href: "/portfolio" },
];

/** Longest matching nav href wins (so /competitions/matches beats /competitions). */
export function activeHref(pathname: string, hrefs: string[]) {
  let best = "";
  for (const h of hrefs) if ((pathname === h || pathname.startsWith(h + "/")) && h.length > best.length) best = h;
  return best;
}
