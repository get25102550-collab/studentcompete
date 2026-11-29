import type { Metadata } from "next";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/core";
import { Page, PageHeader } from "@/components/ui/page";
import { TeamForm } from "../team-form";
import { createTeam } from "../actions";

export const metadata: Metadata = { title: "สร้างทีม" };

export default async function NewTeam({ searchParams }: { searchParams: Promise<{ competition?: string }> }) {
  const sp = await searchParams;
  await requireOnboardedUser();
  const supabase = await createClient();
  const { data: comps } = await supabase.from("competitions").select("id,title").eq("is_published", true).order("title");
  const pre = sp.competition && (comps ?? []).some((c) => c.id === sp.competition) ? sp.competition : null;
  return (
    <Page narrow>
      <PageHeader title="สร้างทีม" description="คุณจะเป็นหัวหน้าทีม หลังสร้างแล้วเพิ่มตำแหน่งที่ต้องการและเชิญเพื่อนได้ทันที" />
      <Card>
        <TeamForm action={createTeam} competitions={comps ?? []} submitLabel="สร้างทีม"
          team={pre ? { id: "", name: "", description: null, competition_id: pre, capacity: 4, is_recruiting: true } : undefined} />
      </Card>
    </Page>
  );
}
