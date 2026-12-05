import { z } from "zod";
import { cleanName, realNameProblem } from "@/lib/real-name";

const trimmed = (max: number, msg = `ไม่เกิน ${max} ตัวอักษร`) => z.string().trim().max(max, msg);
const optionalText = (max: number) =>
  trimmed(max).transform((v) => (v === "" ? null : v)).nullable().optional();
const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()
  .refine((v) => v == null || /^https?:\/\/[^\s]+$/i.test(v), "ใส่ลิงก์ที่ขึ้นต้นด้วย https:// หรือ http://");
const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()
  .refine((v) => v == null || /^\d{4}-\d{2}-\d{2}$/.test(v), "รูปแบบวันที่ไม่ถูกต้อง");
const tagList = (maxItems: number) =>
  z.array(z.string().trim().min(1).max(60)).max(maxItems, `เลือกได้ไม่เกิน ${maxItems} รายการ`);

export const emailSchema = z.string().trim().toLowerCase().email("กรอกอีเมลในรูปแบบ name@school.ac.th");
export const passwordSchema = z
  .string()
  .min(8, "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร")
  .max(72, "รหัสผ่านยาวเกินไป")
  .regex(/[A-Za-z]/, "ต้องมีตัวอักษรอย่างน้อย 1 ตัว")
  .regex(/[0-9]/, "ต้องมีตัวเลขอย่างน้อย 1 ตัว");

/** Real first + last name (Thai or English); nicknames go in the username field. */
export const realFullName = z
  .string()
  .transform(cleanName)
  .pipe(z.string().max(120, "ไม่เกิน 120 ตัวอักษร"))
  .superRefine((v, ctx) => {
    const problem = realNameProblem(v);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** English name, used for the portfolio link name (e.g. "Varongwet Thongjamroon" -> varongwet-t). */
export const fullNameEn = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s+/g, " "))
  .pipe(z.string().min(2, "กรอกชื่อ-นามสกุลภาษาอังกฤษ").max(120, "ไม่เกิน 120 ตัวอักษร").regex(/^[A-Za-z][A-Za-z .'-]*$/, "ใช้ตัวอักษรภาษาอังกฤษเท่านั้น เช่น Somchai Jaidee"))
  .superRefine((v, ctx) => {
    const problem = realNameProblem(v);
    if (problem) ctx.addIssue({ code: "custom", message: problem.replace("สมชาย ใจดี", "Somchai Jaidee") });
  });

export const signUpSchema = z.object({
  full_name: realFullName,
  full_name_en: fullNameEn,
  email: emailSchema,
  password: passwordSchema,
  accept: z.literal("on", { error: "กรุณายอมรับข้อกำหนดและนโยบายความเป็นส่วนตัว" }),
});
export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, "กรอกรหัสผ่าน") });
export const resetRequestSchema = z.object({ email: emailSchema });
export const newPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "รหัสผ่านไม่ตรงกัน", path: ["confirm"] });

export const onboardingStep1 = z
  .object({
    full_name: realFullName,
    full_name_en: fullNameEn,
    education_level: z.enum(["high_school", "university"], { error: "เลือกระดับการศึกษา" }),
    institution: z.string().trim().min(2, "กรอกชื่อโรงเรียนหรือมหาวิทยาลัย").max(160),
    faculty: optionalText(160),
    academic_year: z.coerce.number({ error: "เลือกชั้นปี" }).int().min(1, "เลือกชั้นปี").max(8),
  })
  .refine((v) => v.education_level !== "high_school" || v.academic_year <= 6, {
    message: "นักเรียนมัธยมเลือกได้ ม.1–ม.6",
    path: ["academic_year"],
  });

export const onboardingStep2 = z.object({
  interests: tagList(12).min(1, "เลือกความสนใจอย่างน้อย 1 อย่าง"),
  skills_to_develop: tagList(12),
  learning_goals: optionalText(600),
  career_interests: tagList(8),
});

export const onboardingStep3 = z.object({
  competition_categories: tagList(10),
  competition_formats: z.array(z.enum(["online", "onsite", "hybrid"])).max(3),
  team_preference: z.enum(["individual", "team", "either"], { error: "เลือกรูปแบบการแข่งขัน" }),
  experience_level: z.enum(["none", "some", "experienced"], { error: "เลือกประสบการณ์" }),
});

/** Optional nickname shown instead of the real name (matches profiles_username_check). */
export const usernameSchema = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(
    z.string().min(3, "ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร").max(30, "ไม่เกิน 30 ตัวอักษร")
      .regex(/^[A-Za-z0-9\u0E01-\u0E59_.-]+$/, "ใช้ตัวอักษรไทยหรืออังกฤษ ตัวเลข และ _ . - ได้ ห้ามเว้นวรรค").nullable(),
  );

export const profileSchema = onboardingStep1.and(
  z.object({
    username: usernameSchema,
    show_username: z.boolean(),
    bio: optionalText(600),
    learning_goals: optionalText(600),
    interests: tagList(12),
    skills_to_develop: tagList(12),
    career_interests: tagList(8),
    competition_categories: tagList(10),
    team_preference: z.enum(["individual", "team", "either"]),
    experience_level: z.enum(["none", "some", "experienced"]),
  }),
).refine((v) => !v.show_username || !!v.username, { message: "ตั้งชื่อผู้ใช้ก่อนจึงจะเลือกแสดงแทนชื่อจริงได้", path: ["username"] });

export const privacySchema = z.object({
  is_discoverable: z.boolean(),
  portfolio_public: z.boolean(),
  show_skills_public: z.boolean(),
});

export const selfSkillSchema = z.object({
  skill_id: z.coerce.number().int().positive(),
  self_level: z.coerce.number().int().min(0).max(4),
});

export const answersSchema = z.record(z.string().regex(/^\d+$/), z.string().regex(/^[a-z]$/));

export const practicalSchema = z
  .object({
    assessment_id: z.coerce.number().int().positive(),
    link_url: optionalUrl,
    reflection: z.string().trim().min(20, "อธิบายแนวทางอย่างน้อย 20 ตัวอักษร").max(3000),
  });

export const reviewSchema = z.object({
  submission_id: z.string().uuid(),
  decision: z.enum(["reviewed", "returned"]),
  reviewed_level: z.coerce.number().int().min(1).max(4).optional(),
  reviewer_notes: z.string().trim().min(5, "เขียนความเห็นอย่างน้อย 5 ตัวอักษร").max(2000),
});

export const competitionSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    organizer: z.string().trim().min(2).max(200),
    category: z.string().trim().min(2).max(60),
    description: optionalText(4000),
    deadline: optionalDate,
    starts_on: optionalDate,
    eligibility_levels: z.array(z.enum(["high_school", "university"])).min(1, "เลือกอย่างน้อย 1 ระดับ"),
    min_year: z.coerce.number().int().min(1).max(8).nullable().optional(),
    max_year: z.coerce.number().int().min(1).max(8).nullable().optional(),
    eligibility_note: optionalText(500),
    format: z.enum(["individual", "team", "either"]),
    team_size_min: z.coerce.number().int().min(1).max(20).nullable().optional(),
    team_size_max: z.coerce.number().int().min(1).max(20).nullable().optional(),
    location_type: z.enum(["online", "onsite", "hybrid"]),
    location: optionalText(200),
    official_url: optionalUrl,
    poster_url: optionalUrl.refine((v) => v == null || v.startsWith("https://"), "ลิงก์โปสเตอร์ต้องเป็น https://"),
    gallery_urls: z.array(z.string().trim().max(500).regex(/^https:\/\/[^\s]+$/i, "ลิงก์รูปต้องเป็น https://")).max(12, "เพิ่มรูปได้ไม่เกิน 12 รูป"),
    is_published: z.boolean(),
    source_checked_at: optionalDate,
    requirements: z.array(z.object({ skill_id: z.number().int(), required_level: z.number().int().min(1).max(4) })).max(10),
  })
  .refine((v) => v.min_year == null || v.max_year == null || v.min_year <= v.max_year, {
    message: "ชั้นปีต่ำสุดต้องไม่มากกว่าสูงสุด",
    path: ["max_year"],
  });

export const campSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    organizer: z.string().trim().min(2).max(200),
    category: z.string().trim().min(2).max(60),
    description: optionalText(4000),
    deadline: optionalDate,
    starts_on: optionalDate,
    ends_on: optionalDate,
    eligibility_levels: z.array(z.enum(["high_school", "university"])).min(1, "เลือกอย่างน้อย 1 ระดับ"),
    min_year: z.coerce.number().int().min(1).max(8).nullable().optional(),
    max_year: z.coerce.number().int().min(1).max(8).nullable().optional(),
    eligibility_note: optionalText(500),
    fee: z.coerce.number().int("ใส่เป็นจำนวนเต็ม (บาท)").min(0).max(1_000_000).nullable().optional(),
    seats: z.coerce.number().int().min(1).max(100_000).nullable().optional(),
    location_type: z.enum(["online", "onsite", "hybrid"]),
    location: optionalText(200),
    official_url: z.string().trim().url("ใส่ลิงก์เว็บไซต์ทางการ").refine((v) => /^https?:\/\//i.test(v)),
    poster_url: optionalUrl.refine((v) => v == null || v.startsWith("https://"), "ลิงก์โปสเตอร์ต้องเป็น https://"),
    is_published: z.boolean(),
    source_checked_at: optionalDate,
  })
  .refine((v) => v.min_year == null || v.max_year == null || v.min_year <= v.max_year, { message: "ชั้นปีต่ำสุดต้องไม่มากกว่าสูงสุด", path: ["max_year"] })
  .refine((v) => !v.starts_on || !v.ends_on || v.starts_on <= v.ends_on, { message: "วันสิ้นสุดค่ายต้องไม่ก่อนวันเริ่ม", path: ["ends_on"] });

export const teamSchema = z.object({
  name: z.string().trim().min(2, "ชื่อทีมอย่างน้อย 2 ตัวอักษร").max(80),
  description: optionalText(1000),
  requirements: optionalText(1000),
  competition_id: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .refine((v) => v == null || z.string().uuid().safeParse(v).success, "เลือกการแข่งขันจากรายการ"),
  capacity: z.coerce.number().int().min(2, "อย่างน้อย 2 คน").max(12, "ไม่เกิน 12 คน"),
  is_recruiting: z.boolean(),
});

export const positionSchema = z.object({
  team_id: z.string().uuid(),
  title: z.string().trim().min(2, "กรอกชื่อตำแหน่ง").max(80),
  skill_id: z.coerce.number().int().positive().nullable().optional(),
  min_level: z.coerce.number().int().min(1).max(4).nullable().optional(),
  description: optionalText(500),
});

export const applicationSchema = z.object({
  team_id: z.string().uuid(),
  position_id: z.string().uuid().nullable().optional(),
  message: optionalText(800),
});

export const invitationSchema = z.object({
  team_id: z.string().uuid(),
  invitee_id: z.string().uuid(),
  position_id: z.string().uuid().nullable().optional(),
  message: optionalText(800),
});

export const taskSchema = z.object({
  team_id: z.string().uuid(),
  title: z.string().trim().min(2, "กรอกชื่องาน").max(160),
  description: optionalText(2000),
  assignee_id: z.string().uuid().nullable().optional(),
  milestone_id: z.string().uuid().nullable().optional(),
  due_date: optionalDate,
});

export const milestoneSchema = z.object({
  team_id: z.string().uuid(),
  title: z.string().trim().min(2, "กรอกชื่อหมุดหมาย").max(120),
  due_date: optionalDate,
});

export const projectSchema = z.object({
  title: z.string().trim().min(2, "กรอกชื่อโครงงาน").max(160),
  description: optionalText(3000),
  role: optionalText(120),
  url: optionalUrl,
  started_on: optionalDate,
  ended_on: optionalDate,
  is_public: z.boolean(),
  skill_ids: z.array(z.coerce.number().int().positive()).max(8),
});

export const achievementSchema = z.object({
  title: z.string().trim().min(2, "กรอกชื่อการสอบแข่งขันหรือรางวัล").max(160),
  issuer: optionalText(160),
  awarded_on: optionalDate,
  description: optionalText(1000),
  is_public: z.boolean(),
});

export const certificateSchema = z.object({
  title: z.string().trim().min(2, "กรอกชื่อใบประกาศ").max(160),
  issuer: z.string().trim().min(2, "กรอกผู้ออกใบประกาศ").max(160),
  issued_on: optionalDate,
  credential_url: optionalUrl,
  is_public: z.boolean(),
  skill_ids: z.array(z.coerce.number().int().positive()).max(8),
});

export const entrySchema = z.object({
  competition_name: z.string().trim().min(2, "กรอกชื่อการแข่งขัน").max(200),
  entered_on: optionalDate,
  team_name: optionalText(120),
  result: optionalText(160),
  is_public: z.boolean(),
  skill_ids: z.array(z.coerce.number().int().positive()).max(8),
});

export const evidenceSchema = z.object({
  skill_id: z.coerce.number().int().positive(),
  kind: z.enum(["project", "certificate", "competition", "practical_task", "other"]),
  title: z.string().trim().min(2, "กรอกชื่อหลักฐาน").max(160),
  description: optionalText(1000),
  url: optionalUrl,
  is_public: z.boolean(),
});

/** Read a checkbox (present => true). */
export const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";
export const list = (fd: FormData, k: string) => fd.getAll(k).map(String).filter(Boolean);
export const str = (fd: FormData, k: string) => (fd.get(k) == null ? "" : String(fd.get(k)));
