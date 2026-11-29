import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { thDateTime } from "@/lib/format";
import { Card } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import { markAllNotificationsRead } from "../shared-actions";

export const metadata: Metadata = { title: "การแจ้งเตือน" };

export default async function NotificationsPage() {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
  return (
    <Page narrow>
      <PageHeader title="การแจ้งเตือน" description="แจ้งเมื่อมีคำขอเข้าทีม คำเชิญ งานที่ได้รับมอบหมาย และผลการตรวจงาน"
        actions={data?.some((n) => !n.read_at) ? <form action={markAllNotificationsRead}><button className="sc-btn sc-btn--outline" type="submit">ทำเครื่องหมายว่าอ่านทั้งหมด</button></form> : undefined} />
      <Card padding="compact">
        {!data?.length ? <EmptyState icon={Bell} title="ยังไม่มีการแจ้งเตือน" /> : (
          <ul className="list-reset divided">
            {data.map((n) => (
              <li key={n.id} style={{ padding: "12px 4px", display: "flex", gap: 10 }}>
                {!n.read_at && <span className="sc-notif__unread" aria-label="ยังไม่อ่าน" style={{ marginTop: 8 }} />}
                <div className="stack-sm" style={{ gap: 2 }}>
                  {n.link ? <Link href={n.link} style={{ fontWeight: n.read_at ? 400 : 600 }}>{n.title}</Link> : <span>{n.title}</span>}
                  {n.body && <span className="sc-body-sm sc-secondary">{n.body}</span>}
                  <span className="sc-body-sm sc-muted">{thDateTime(n.created_at)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Page>
  );
}
