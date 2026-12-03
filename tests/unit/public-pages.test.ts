import { describe, expect, it } from "vitest";
import { placeLabel, teamSize } from "@/lib/data/competitions";
import { shortOrganizer } from "@/lib/data/landing";
import { categoryLabel } from "@/lib/options";

describe("competition labels", () => {
  it("shows a fixed team size once", () => {
    expect(teamSize(4, 4)).toBe("4 คน");
    expect(teamSize(2, 5)).toBe("2–5 คน");
    expect(teamSize(null, 3)).toBe("1–3 คน");
  });

  it("does not repeat the format in the location", () => {
    expect(placeLabel("ออนไซต์", "ออนไซต์ (Onsite)")).toBe("ออนไซต์");
    expect(placeLabel("ออนไลน์", "ออนไลน์ผ่าน Jitsi")).toBe("ออนไลน์ · ผ่าน Jitsi");
    expect(placeLabel("ไฮบริด", "คณะรัฐศาสตร์ จุฬาลงกรณ์มหาวิทยาลัย")).toBe("ไฮบริด · คณะรัฐศาสตร์ จุฬาลงกรณ์มหาวิทยาลัย");
    expect(placeLabel("ออนไลน์", null)).toBe("ออนไลน์");
  });

  it("shows built-in categories in Thai and leaves others as they are", () => {
    expect(categoryLabel("Data & AI")).toBe("ข้อมูลและ AI");
    expect(categoryLabel("Social Impact")).toBe("เพื่อสังคม");
    expect(categoryLabel("หมวดใหม่")).toBe("หมวดใหม่");
  });
});

describe("organizer strip", () => {
  it("keeps the main organizer name short", () => {
    expect(shortOrganizer("กองทุนบำเหน็จบำนาญข้าราชการ (กบข. / GPF) ร่วมกับ คณะพาณิชยศาสตร์และการบัญชี มหาวิทยาลัยธรรมศาสตร์")).toBe("กองทุนบำเหน็จบำนาญข้าราชการ");
    expect(shortOrganizer("สกมช. / NCSA")).toBe("สกมช.");
    expect(shortOrganizer("The Next Decade × PassionSeed")).toBe("The Next Decade");
    expect(shortOrganizer("AIS อุ่นใจ CYBER ร่วมกับกระทรวงการอุดมศึกษา")).toBe("AIS อุ่นใจ CYBER");
    expect(shortOrganizer("คณะรัฐศาสตร์ จุฬาลงกรณ์มหาวิทยาลัย")).toBe("คณะรัฐศาสตร์ จุฬาลงกรณ์มหาวิทยาลัย");
  });
});

describe("explore visit counter", () => {
  it("lets anonymous visitors reach the tracking endpoint without a login redirect", async () => {
    const { isPublic } = await import("@/lib/supabase/proxy");
    expect(isPublic("/api/track/explore")).toBe(true);
    expect(isPublic("/explore")).toBe(true);
    expect(isPublic("/api/admin/anything")).toBe(false);
  });
});
