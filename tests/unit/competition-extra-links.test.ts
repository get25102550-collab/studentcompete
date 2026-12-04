import { describe, expect, it } from "vitest";
import { cleanExtraLinks, extraLinksFromForm, extraLinksSchema, linkKind, linkLabel } from "@/lib/competitions/extra-links";
import { toEnglish } from "@/lib/i18n/translate";

function form(rows: [string, string, string][]) {
  const fd = new FormData();
  for (const [label, url, note] of rows) { fd.append("link_label", label); fd.append("link_url", url); fd.append("link_note", note); }
  return fd;
}

describe("competition extra links", () => {
  it("recognises common link kinds", () => {
    expect(linkKind("https://forms.gle/abc")).toBe("form");
    expect(linkKind("https://docs.google.com/forms/d/e/x/viewform")).toBe("form");
    expect(linkKind("https://docs.google.com/document/d/x")).toBe("drive");
    expect(linkKind("https://www.facebook.com/somepage")).toBe("facebook");
    expect(linkKind("https://line.me/ti/g2/abc")).toBe("line");
    expect(linkKind("https://youtu.be/abc")).toBe("youtube");
    expect(linkKind("https://example.org")).toBe("link");
  });

  it("reads rows from the form, drops empty and duplicate URLs, adds https://", () => {
    const links = extraLinksFromForm(form([
      ["สมัครแข่งขัน", "https://forms.gle/abc", "ทีมละ 1 ฟอร์ม"],
      ["", "", ""],
      ["ซ้ำ", "https://forms.gle/abc", ""],
      ["", "facebook.com/page", ""],
    ]));
    expect(links).toEqual([
      { label: "สมัครแข่งขัน", url: "https://forms.gle/abc", note: "ทีมละ 1 ฟอร์ม" },
      { label: "", url: "https://facebook.com/page", note: "" },
    ]);
    expect(extraLinksSchema.safeParse(links).success).toBe(true);
    expect(linkLabel(links[1])).toBe("เพจ Facebook");
  });

  it("rejects bad links and too many links", () => {
    expect(extraLinksSchema.safeParse([{ label: "", url: "javascript:alert(1)", note: "" }]).success).toBe(false);
    const many = Array.from({ length: 9 }, (_, i) => ({ label: "", url: `https://example.org/${i}`, note: "" }));
    expect(extraLinksSchema.safeParse(many).success).toBe(false);
  });

  it("keeps only well-formed links from the database", () => {
    expect(cleanExtraLinks(null)).toEqual([]);
    expect(cleanExtraLinks([{ url: "javascript:x" }, { label: 1, url: "https://a.b" }, "x"])).toEqual([{ label: "", url: "https://a.b", note: "" }]);
  });

  it("has English for the new UI text", () => {
    for (const th of ["ลิงก์ที่เกี่ยวข้อง", "ลิงก์อื่นที่เกี่ยวข้อง", "เพิ่มลิงก์อีก", "หัวข้อลิงก์ที่ 2", "หัวข้อ เช่น แบบฟอร์ม Google Form", "เพจ Facebook"]) {
      expect(toEnglish(th), th).not.toBeNull();
    }
  });
});
