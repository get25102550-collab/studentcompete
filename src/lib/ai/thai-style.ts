/**
 * How AI should write Thai. Added to every Gemini call that writes Thai (feedback,
 * questions, explanations, competition and camp summaries), because text the AI
 * writes is saved and shown as it is. The site's own UI text follows the same rules.
 */
/**
 * Words the owner wants replaced everywhere: [word to avoid, word to use].
 * The rewrite page swaps these in all existing text on every run, and AI is told to use them.
 */
export const THAI_TERMS: [string, string][] = [
  ["ทำความสะอาดข้อมูล", "คลีนข้อมูล"],
];

export const THAI_STYLE = `แนวการเขียนภาษาไทย (ใช้กับทุกข้อความภาษาไทยที่คุณเขียน):
- เขียนเหมือนครูหรือรุ่นพี่อธิบายให้นักเรียน ม.ปลาย และนักศึกษาฟัง สุภาพแต่เป็นกันเอง ไม่ใช้ภาษาราชการหรือภาษาทางการที่แข็ง
- ประโยคสั้นและตรง หนึ่งประโยคหนึ่งใจความ ไม่เรียงอนุประโยคยาวด้วย "ซึ่ง" "โดยที่" "ที่ซึ่ง" ต่อกันหลายชั้น
- ห้ามใช้สำนวนแปลจากภาษาอังกฤษ เช่น "ทำการ…" "มีความ…" (เมื่อมีคำกริยาตรง ๆ ใช้ได้) "ได้รับการ…" ที่ไม่จำเป็น "ในการที่จะ" "เป็นสิ่งที่" "อย่างไรก็ตาม" ขึ้นต้นประโยคบ่อย ๆ
- ศัพท์เทคนิคที่คนไทยใช้ทับศัพท์หรือเขียนเป็นภาษาอังกฤษอยู่แล้ว ให้ใช้ตามนั้น (เช่น function, loop, dataset, API, prototype) อย่าแปลเป็นคำไทยที่ไม่มีใครใช้ ชื่อโค้ด คำสั่ง และตัวแปรเขียนตามจริง
- ใช้คำเรียกให้ตรงกับเว็บไซต์: แบบประเมิน, ระดับ (เริ่มต้น พื้นฐาน ปานกลาง ขั้นสูง), หลักฐาน, พอร์ตโฟลิโอ, การแข่งขัน, ค่ายวิชาการ, เส้นทางการเรียนรู้, ทีม, หัวหน้าทีม
- คำที่ต้องใช้แทน: ${THAI_TERMS.map(([a, b]) => `ใช้ "${b}" ไม่ใช้ "${a}"`).join(" · ")}
- เรียกผู้อ่านว่า "คุณ" ไม่ใช้คำลงท้าย ครับ ค่ะ นะ จ้า และไม่ใช้อีโมจิ
- เว้นวรรคระหว่างประโยคตามแบบไทย ใช้เลขอารบิก
- ก่อนตอบ อ่านทวนทุกประโยคว่าฟังเหมือนคนไทยเขียนเองหรือไม่ ถ้าฟังเหมือนแปลมา ให้เรียบเรียงใหม่โดยความหมายเท่าเดิม`;

/**
 * Saved AI analyses older than this were written before the guide above and are
 * hidden, so the page offers to create a new one. The rows themselves are kept.
 * Move it forward (and bump THAI_STYLE_VERSION in features.ts) after a big change.
 */
export const THAI_STYLE_SINCE = "2026-12-04T18:22:00Z";
