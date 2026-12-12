import { describe, expect, it } from "vitest";
import { eventEndDate, eventFields, lowestFee, offerValidFrom } from "@/lib/event-offer";

describe("event structured data fields", () => {
  it("uses the lowest fixed fee, free counts, unknown is null", () => {
    expect(lowestFee([{ label: "ทีม", amount: 1500, note: "" }, { label: "Early", amount: 900, note: "" }])).toBe(900);
    expect(lowestFee([{ label: "ไม่มีค่าสมัคร", amount: 0, note: "" }])).toBe(0);
    expect(lowestFee([{ label: "ค่าที่พัก", amount: null, note: "ตามจริง" }])).toBeNull();
    expect(lowestFee([])).toBeNull();
  });

  it("ends on the last schedule date, or the start date", () => {
    const schedule = [
      { label: "ปิดรับสมัคร", date: "2027-01-10", end_date: null },
      { label: "รอบชิง", date: "2027-03-01", end_date: "2027-03-03" },
    ];
    expect(eventEndDate("2027-02-01", schedule)).toBe("2027-03-03");
    expect(eventEndDate("2027-02-01", [])).toBe("2027-02-01");
    expect(eventEndDate("2027-02-01", schedule, "2027-02-05")).toBe("2027-02-05");
    expect(eventEndDate("2027-05-01", schedule)).toBe("2027-05-01");
  });

  it("takes validFrom from a เปิดรับสมัคร row, else the listing date, never after the deadline", () => {
    expect(offerValidFrom({ schedule: [{ label: "เปิดรับสมัคร", date: "2026-11-01", end_date: null }], createdAt: "2026-12-01T10:00:00Z" })).toBe("2026-11-01");
    expect(offerValidFrom({ createdAt: "2026-12-01T10:00:00Z", deadline: "2027-01-10" })).toBe("2026-12-01");
    expect(offerValidFrom({ createdAt: "2026-12-20T10:00:00Z", deadline: "2026-12-12" })).toBe("2026-12-12");
  });

  it("builds a full offer with THB, availability and performer", () => {
    const f = eventFields({ startDate: "2027-02-01", organizer: "สวทช.", organizerUrl: "https://x.th", offerUrl: "https://x.th/apply",
      deadline: "2027-01-10", createdAt: "2026-12-01T00:00:00Z", price: 0, today: new Date("2026-12-12T00:00:00Z") });
    expect(f.performer).toEqual({ "@type": "Organization", name: "สวทช.", url: "https://x.th" });
    expect(f.endDate).toBe("2027-02-01");
    expect(f.offers).toEqual({ "@type": "Offer", url: "https://x.th/apply", price: 0, priceCurrency: "THB",
      availability: "https://schema.org/InStock", validFrom: "2026-12-01", validThrough: "2027-01-10" });
    const closed = eventFields({ startDate: "2026-12-01", organizer: "A", deadline: "2026-11-01", price: null, today: new Date("2026-12-12T00:00:00Z") });
    expect(closed.offers.availability).toBe("https://schema.org/SoldOut");
    expect("price" in closed.offers).toBe(false);
  });
});
