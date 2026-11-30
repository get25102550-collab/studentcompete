/**
 * Which skills in the competency framework relate to what a student said they are
 * interested in (interests, skills to develop, careers, competition categories).
 * Used to put the most relevant assessments first, so the list follows the profile.
 */
const BY_CODE: Record<string, string[]> = {
  // interests
  "เขียนโปรแกรม": ["python", "algorithms", "problem_solving", "web_dev"],
  "พัฒนาเว็บและแอป": ["web_dev", "ux_design", "product_thinking"],
  "ปัญญาประดิษฐ์": ["ml_basics", "ai_literacy", "python", "data_analysis"],
  "วิทยาการข้อมูล": ["data_analysis", "python", "ml_basics"],
  "หุ่นยนต์": ["engineering_design", "problem_solving", "python"],
  "อิเล็กทรอนิกส์": ["engineering_design", "problem_solving"],
  "คณิตศาสตร์": ["problem_solving", "algorithms", "data_analysis"],
  "วิทยาศาสตร์": ["problem_solving", "data_analysis", "engineering_design"],
  "สิ่งแวดล้อม": ["data_analysis", "engineering_design", "product_thinking"],
  "สุขภาพและการแพทย์": ["data_analysis", "ai_literacy", "product_thinking"],
  "ออกแบบ UX/UI": ["ux_design", "product_thinking"],
  "ธุรกิจและสตาร์ทอัพ": ["product_thinking", "presentation", "teamwork"],
  "นวัตกรรมสังคม": ["product_thinking", "engineering_design", "teamwork"],
  "การนำเสนอ": ["presentation"],
  // skills to develop
  "Python": ["python"],
  "การวิเคราะห์ข้อมูล": ["data_analysis"],
  "Machine Learning": ["ml_basics"],
  "พัฒนาเว็บ": ["web_dev"],
  "อัลกอริทึม": ["algorithms"],
  "การแก้ปัญหา": ["problem_solving"],
  "การออกแบบ UX/UI": ["ux_design"],
  "การทำงานเป็นทีม": ["teamwork"],
  // careers
  "นักพัฒนาซอฟต์แวร์": ["python", "web_dev", "algorithms"],
  "นักวิทยาศาสตร์ข้อมูล": ["data_analysis", "ml_basics", "python"],
  "วิศวกร": ["engineering_design", "problem_solving"],
  "นักออกแบบ": ["ux_design", "product_thinking"],
  "นักวิจัย": ["data_analysis", "problem_solving"],
  "ผู้ประกอบการ": ["product_thinking", "presentation"],
  // competition categories
  "Data & AI": ["data_analysis", "ml_basics", "ai_literacy"],
  "Programming": ["python", "algorithms"],
  "Innovation": ["product_thinking", "engineering_design"],
  "Academic": ["problem_solving"],
  "Design": ["ux_design"],
  "Robotics": ["engineering_design", "python"],
  "Business": ["product_thinking", "presentation"],
  "Science": ["problem_solving", "data_analysis"],
  "Social Impact": ["product_thinking", "teamwork"],
};

type SkillLike = { id: number; code: string; name_th: string; name_en: string };
type ProfileLike = { interests?: string[] | null; skills_to_develop?: string[] | null; career_interests?: string[] | null; competition_categories?: string[] | null };

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/** Relevance per skill id (higher = closer to the profile). Skills with no link are left out. */
export function skillRelevance(profile: ProfileLike, skills: SkillLike[]): Map<number, { score: number; because: string[] }> {
  const out = new Map<number, { score: number; because: string[] }>();
  const add = (s: SkillLike, w: number, why: string) => {
    const cur = out.get(s.id) ?? { score: 0, because: [] };
    cur.score += w;
    if (!cur.because.includes(why)) cur.because.push(why);
    out.set(s.id, cur);
  };
  const groups: [string[] | null | undefined, number][] = [
    [profile.skills_to_develop, 3], [profile.interests, 2], [profile.career_interests, 1], [profile.competition_categories, 1],
  ];
  for (const [items, weight] of groups) {
    for (const item of items ?? []) {
      const codes = BY_CODE[item] ?? [];
      const n = norm(item);
      for (const s of skills) {
        // Known pairs, plus a name match for custom entries and skills an admin added.
        const named = n.length >= 3 && (norm(s.name_th).includes(n) || norm(s.name_en).includes(n) || n.includes(norm(s.name_en)));
        if (codes.includes(s.code) || named) add(s, weight, item);
      }
    }
  }
  return out;
}
