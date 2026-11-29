-- LOCAL DEVELOPMENT ONLY. Do not run against production.
-- These competitions are fictional samples (is_sample = true) and are labelled
-- "ตัวอย่างสมมติ" in the UI. Real competitions must be added by an admin from
-- the organizer's official information.

insert into public.competitions (id, title, organizer, category, description, deadline, eligibility_levels, min_year, max_year,
  format, team_size_min, team_size_max, location_type, location, official_url, is_published, is_sample) values
('00000000-0000-4000-8000-000000000001', 'Open Data Youth Challenge (ตัวอย่าง)', 'ผู้จัดตัวอย่าง', 'Data & AI',
 'การแข่งขันตัวอย่างสำหรับทดสอบระบบ: วิเคราะห์ข้อมูลเปิดเพื่อเสนอแนวทางแก้ปัญหาในชุมชน', current_date + 30,
 '{university}', 1, 4, 'team', 2, 4, 'online', null, 'https://example.com/sample-open-data', true, true),
('00000000-0000-4000-8000-000000000002', 'Young Innovators Science Fair (ตัวอย่าง)', 'ผู้จัดตัวอย่าง', 'Academic',
 'การแข่งขันตัวอย่างสำหรับทดสอบระบบ: โครงงานวิทยาศาสตร์สำหรับนักเรียนมัธยม', current_date + 45,
 '{high_school}', 4, 6, 'either', 1, 3, 'onsite', 'กรุงเทพมหานคร', 'https://example.com/sample-science-fair', true, true),
('00000000-0000-4000-8000-000000000003', 'Campus Climate Hackathon (ตัวอย่าง)', 'ผู้จัดตัวอย่าง', 'Innovation',
 'การแข่งขันตัวอย่างสำหรับทดสอบระบบ: สร้างต้นแบบซอฟต์แวร์เพื่อลดการใช้พลังงาน', current_date + 10,
 '{high_school,university}', null, null, 'team', 3, 5, 'hybrid', 'กรุงเทพมหานคร / ออนไลน์', 'https://example.com/sample-hackathon', true, true),
('00000000-0000-4000-8000-000000000004', 'Student UX Design Sprint (ตัวอย่าง)', 'ผู้จัดตัวอย่าง', 'Design',
 'การแข่งขันตัวอย่างสำหรับทดสอบระบบ: ออกแบบแอปบริการนักเรียนภายใน 48 ชั่วโมง', current_date + 60,
 '{high_school,university}', null, null, 'individual', 1, 1, 'online', null, 'https://example.com/sample-ux-sprint', true, true),
('00000000-0000-4000-8000-000000000005', 'Regional Maths & Logic Challenge (ตัวอย่าง)', 'ผู้จัดตัวอย่าง', 'Academic',
 'การแข่งขันตัวอย่างสำหรับทดสอบระบบ: โจทย์ตรรกะและการแก้ปัญหา', current_date - 5,
 '{high_school}', 1, 6, 'individual', 1, 1, 'onsite', 'เชียงใหม่', 'https://example.com/sample-maths', true, true);

insert into public.competition_requirements (competition_id, skill_id, required_level) values
('00000000-0000-4000-8000-000000000001', 101, 3), ('00000000-0000-4000-8000-000000000001', 201, 3), ('00000000-0000-4000-8000-000000000001', 501, 2),
('00000000-0000-4000-8000-000000000002', 301, 2), ('00000000-0000-4000-8000-000000000002', 501, 2),
('00000000-0000-4000-8000-000000000003', 101, 2), ('00000000-0000-4000-8000-000000000003', 401, 2), ('00000000-0000-4000-8000-000000000003', 502, 2),
('00000000-0000-4000-8000-000000000004', 401, 3), ('00000000-0000-4000-8000-000000000004', 402, 2),
('00000000-0000-4000-8000-000000000005', 301, 3);
