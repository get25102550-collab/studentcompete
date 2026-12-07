import { Button, Card, LinkButton } from "@/components/ui/core";
import { Download } from "@/components/ui/icons";
import { Field, Select, Textarea, TextInput } from "@/components/ui/forms";
import { CopyButton } from "@/components/referral/copy-button";
import { SITE_URL } from "@/lib/env";
import { buildSocialPost, cleanHighlights, socialCaption, MAX_HIGHLIGHTS, RIBBON_CHOICES, type SocialPostInput } from "@/lib/competitions/social-post";

export type SocialParams = { ribbon?: string; h?: string; t?: string };

const RIBBON_LABEL: Record<(typeof RIBBON_CHOICES)[number], string> = {
  auto: "อัตโนมัติ (ตามวันเผยแพร่/วันปิดรับ)",
  "งานแข่งใหม่": "งานแข่งใหม่",
  "ใกล้ปิดรับสมัคร": "ใกล้ปิดรับสมัคร",
  "เปิดรับสมัคร": "เปิดรับสมัคร",
  none: "ไม่ใส่ป้าย",
};

/** Admin card: preview + download the Instagram/Facebook post images and copy a caption. */
export function SocialPostCard({ c, sp }: { c: SocialPostInput; sp: SocialParams }) {
  const ribbon = RIBBON_CHOICES.includes(sp.ribbon as (typeof RIBBON_CHOICES)[number]) ? sp.ribbon! : "auto";
  const highlights = cleanHighlights(sp.h);
  const title = sp.t?.trim().slice(0, 200) ?? "";
  const post = buildSocialPost(c, SITE_URL, { ribbon, highlights, title });
  const caption = socialCaption(post);
  const q = new URLSearchParams({ ribbon });
  highlights.forEach((h) => q.append("h", h));
  if (title) q.set("t", title);
  const src = (size: "4x5" | "1x1", download = false) => `/admin/competitions/${c.id}/social?size=${size}&${q.toString()}${download ? "&download=1" : ""}`;

  return (
    <Card id="social" title="รูปโพสต์ Instagram / Facebook" subtitle="รูปพร้อมโพสต์ 2 ขนาด มีโปสเตอร์ ข้อมูลสำคัญ และ QR ไปหน้างานแข่งบนเว็บ">
      <form method="get" action={`/admin/competitions/${c.id}#social`} style={{ display: "grid", gap: 12 }}>
        <Field label="ป้ายมุมซ้ายบน" name="ribbon">
          <Select name="ribbon" defaultValue={ribbon} options={RIBBON_CHOICES.map((r) => ({ value: r, label: RIBBON_LABEL[r] }))} />
        </Field>
        <Field label="หัวข้อบนรูป" name="t" optional hint="เว้นว่างจะใช้ชื่อการแข่งขัน">
          <TextInput name="t" defaultValue={title} maxLength={200} placeholder={c.title} />
        </Field>
        <Field label={`ไฮไลต์ (บรรทัดละ 1 ข้อ สูงสุด ${MAX_HIGHLIGHTS} ข้อ)`} name="h" optional hint="รูปสี่เหลี่ยมจัตุรัสแสดง 3 ข้อแรก เว้นว่างจะใช้ไฮไลต์พื้นฐาน">
          <Textarea name="h" defaultValue={highlights.join("\n")} rows={4} maxLength={400} placeholder={post.highlights.join("\n")} />
        </Field>
        <div><Button type="submit" variant="outline" size="sm">อัปเดตตัวอย่าง</Button></div>
      </form>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 20 }}>
        {(["4x5", "1x1"] as const).map((size) => (
          <figure key={size} style={{ margin: 0, display: "grid", gap: 8, width: 260 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(size)} alt={`ตัวอย่างรูปโพสต์ ${size === "4x5" ? "แนวตั้ง 4:5" : "สี่เหลี่ยม 1:1"}`} width={260} height={size === "4x5" ? 325 : 260} loading="lazy" style={{ width: 260, height: "auto", borderRadius: 8, border: "1px solid var(--sc-border, #ddd)" }} />
            <LinkButton href={src(size, true)} external variant="outline" size="sm" icon={Download}>
              {size === "4x5" ? "ดาวน์โหลด 4:5 (1080×1350)" : "ดาวน์โหลด 1:1 (1080×1080)"}
            </LinkButton>
          </figure>
        ))}
      </div>

      <div style={{ marginTop: 20, display: "grid", gap: 8 }}>
        <Field label="แคปชัน" name="caption" optional>
          <Textarea name="caption" defaultValue={caption} rows={10} readOnly />
        </Field>
        <div><CopyButton text={caption} label="คัดลอกแคปชัน" toast="คัดลอกแคปชันแล้ว" variant="outline" /></div>
      </div>
      <p className="sc-body-sm sc-secondary" style={{ marginBottom: 0 }}>โปสเตอร์ต้องเป็น PNG/JPG/GIF ที่โหลดได้ ถ้าโหลดไม่ได้ รูปจะแสดงชื่องานแทนโปสเตอร์</p>
    </Card>
  );
}
