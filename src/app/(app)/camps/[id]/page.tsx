import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAdmin, requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCamp } from "@/lib/data/camps";
import { Alert } from "@/components/ui/feedback";
import { LinkButton } from "@/components/ui/core";
import { Page } from "@/components/ui/page";
import { CampDetail } from "@/components/camps/camp-views";
import { CampBookmarkButton } from "@/components/camps/camp-bookmark-button";
import { ExploreBeacon } from "@/components/analytics/explore-beacon";

export const metadata: Metadata = { title: "รายละเอียดค่ายวิชาการ" };

export default async function CampDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const [c, { data: bm }, admin] = await Promise.all([
    getCamp(id),
    supabase.from("camp_bookmarks").select("camp_id").eq("user_id", user.id).eq("camp_id", id).maybeSingle(),
    isAdmin(),
  ]);
  // Admins can preview drafts (row-level security lets them read unpublished rows).
  if (!c || (!c.is_published && !admin)) notFound();
  return (
    <Page>
      <ExploreBeacon />
      {!c.is_published && <Alert tone="warning" title="ฉบับร่าง">ค่ายนี้ยังไม่เผยแพร่ นักเรียนยังมองไม่เห็น</Alert>}
      <CampDetail c={c} back="/camps"
        actions={<>{admin && <LinkButton href={`/admin/camps/${c.id}`} variant="outline">แก้ไข</LinkButton>}{c.is_published && <CampBookmarkButton campId={c.id} saved={!!bm} size="md" />}</>} />
    </Page>
  );
}
