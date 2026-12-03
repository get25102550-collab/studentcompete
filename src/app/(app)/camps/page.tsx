import type { Metadata } from "next";
import { Bookmark, Trophy } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listCamps } from "@/lib/data/camps";
import { LinkButton } from "@/components/ui/core";
import { Page, PageHeader } from "@/components/ui/page";
import { CampList, filterCamps, type CampSP } from "@/components/camps/camp-views";
import { CampBookmarkButton } from "@/components/camps/camp-bookmark-button";
import { ExploreBeacon } from "@/components/analytics/explore-beacon";

export const metadata: Metadata = { title: "ค่ายวิชาการ" };

export default async function CampsPage({ searchParams }: { searchParams: Promise<CampSP & { saved?: string }> }) {
  const sp = await searchParams;
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  const q = (sp.q ?? "").trim().slice(0, 100);
  const [{ data: rows }, { data: bm }] = await Promise.all([
    listCamps({ q, category: sp.category }),
    supabase.from("camp_bookmarks").select("camp_id").eq("user_id", user.id),
  ]);
  const saved = new Set((bm ?? []).map((b) => b.camp_id));
  let items = filterCamps(rows, sp, profile.education_level);
  if (sp.saved === "1") items = items.filter((x) => saved.has(x.c.id));
  return (
    <Page>
      <ExploreBeacon />
      <PageHeader title="ค่ายวิชาการ" description="ค่ายวิชาการสำหรับนักเรียนและนักศึกษา ข้อมูลมาจากผู้จัดอย่างเป็นทางการ ตรวจสอบรายละเอียดล่าสุดที่เว็บไซต์ผู้จัดก่อนสมัครเสมอ"
        actions={<><LinkButton href={sp.saved === "1" ? "/camps" : "/camps?saved=1"} icon={Bookmark} variant="outline">{sp.saved === "1" ? "ดูค่ายทั้งหมด" : `ค่ายที่บันทึกไว้${saved.size ? ` (${saved.size})` : ""}`}</LinkButton>
          <LinkButton href="/competitions" icon={Trophy} variant="ghost">ดูงานแข่งขัน</LinkButton></>} />
      <CampList base="/camps" sp={sp} items={items} levelChips={[{ value: "mine", label: "ตรงกับระดับการศึกษาของฉัน" }]}
        cardActions={(c) => <CampBookmarkButton campId={c.id} saved={saved.has(c.id)} />} />
    </Page>
  );
}
