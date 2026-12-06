/**
 * Thailand's six geographic regions (the Royal Institute grouping taught in schools)
 * and which provinces belong to each. Safe for client and server.
 */
export type RegionId = "north" | "northeast" | "central" | "east" | "west" | "south";

export const REGIONS: { id: RegionId; name: string; provinces: string[] }[] = [
  { id: "north", name: "ภาคเหนือ", provinces: ["เชียงราย", "เชียงใหม่", "น่าน", "พะเยา", "แพร่", "แม่ฮ่องสอน", "ลำปาง", "ลำพูน", "อุตรดิตถ์"] },
  { id: "northeast", name: "ภาคตะวันออกเฉียงเหนือ", provinces: ["กาฬสินธุ์", "ขอนแก่น", "ชัยภูมิ", "นครพนม", "นครราชสีมา", "บึงกาฬ", "บุรีรัมย์", "มหาสารคาม", "มุกดาหาร", "ยโสธร", "ร้อยเอ็ด", "เลย", "ศรีสะเกษ", "สกลนคร", "สุรินทร์", "หนองคาย", "หนองบัวลำภู", "อำนาจเจริญ", "อุดรธานี", "อุบลราชธานี"] },
  { id: "central", name: "ภาคกลาง", provinces: ["กรุงเทพมหานคร", "กำแพงเพชร", "ชัยนาท", "นครนายก", "นครปฐม", "นครสวรรค์", "นนทบุรี", "ปทุมธานี", "พระนครศรีอยุธยา", "พิจิตร", "พิษณุโลก", "เพชรบูรณ์", "ลพบุรี", "สมุทรปราการ", "สมุทรสงคราม", "สมุทรสาคร", "สิงห์บุรี", "สุโขทัย", "สุพรรณบุรี", "สระบุรี", "อ่างทอง", "อุทัยธานี"] },
  { id: "east", name: "ภาคตะวันออก", provinces: ["จันทบุรี", "ฉะเชิงเทรา", "ชลบุรี", "ตราด", "ปราจีนบุรี", "ระยอง", "สระแก้ว"] },
  { id: "west", name: "ภาคตะวันตก", provinces: ["กาญจนบุรี", "ตาก", "ประจวบคีรีขันธ์", "เพชรบุรี", "ราชบุรี"] },
  { id: "south", name: "ภาคใต้", provinces: ["กระบี่", "ชุมพร", "ตรัง", "นครศรีธรรมราช", "นราธิวาส", "ปัตตานี", "พังงา", "พัทลุง", "ภูเก็ต", "ระนอง", "สตูล", "สงขลา", "สุราษฎร์ธานี", "ยะลา"] },
];

const REGION_OF = new Map<string, RegionId>(REGIONS.flatMap((r) => r.provinces.map((p) => [p, r.id] as const)));

export const ALL_PROVINCES = REGIONS.flatMap((r) => r.provinces).sort((a, b) => a.localeCompare(b, "th"));

export function regionOf(province: string | null | undefined): RegionId | null {
  return (province && REGION_OF.get(province)) || null;
}

export function regionName(id: string | null | undefined) {
  return REGIONS.find((r) => r.id === id)?.name ?? null;
}

export function isRegionId(v: unknown): v is RegionId {
  return typeof v === "string" && REGIONS.some((r) => r.id === v);
}

export function isProvince(v: unknown): v is string {
  return typeof v === "string" && REGION_OF.has(v);
}

/** Short forms students type in place of the full province name. */
const ALIASES: [string, string][] = [["กรุงเทพ", "กรุงเทพมหานคร"], ["กทม", "กรุงเทพมหานคร"], ["อยุธยา", "พระนครศรีอยุธยา"], ["โคราช", "นครราชสีมา"], ["บางกอก", "กรุงเทพมหานคร"]];

/** A province named inside free text (e.g. a school a student added themselves), or null. */
export function provinceInText(text: string | null | undefined): string | null {
  if (!text) return null;
  // Longest names first so "นครศรีธรรมราช" wins over shorter overlaps.
  for (const p of [...REGION_OF.keys()].sort((a, b) => b.length - a.length)) if (text.includes(p)) return p;
  for (const [a, p] of ALIASES) if (text.includes(a)) return p;
  return null;
}
