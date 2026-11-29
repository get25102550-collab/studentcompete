import { requireOnboardedUser, isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/shell/sidebar";
import { MobileNav, TopBar } from "@/components/shell/topbar";
import { RevealOnScroll } from "@/components/motion/reveal";
import { signOut } from "@/app/(auth)/actions";
import { markAllNotificationsRead } from "./shared-actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  const [notifs, unread, invites, admin] = await Promise.all([
    supabase.from("notifications").select("id,title,body,link,read_at,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(6),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("read_at", null),
    supabase.from("team_invitations").select("id", { count: "exact", head: true }).eq("invitee_id", user.id).eq("status", "pending"),
    isAdmin(),
  ]);
  // pending applications to teams I own
  const { data: owned } = await supabase.from("teams").select("id").eq("owner_id", user.id);
  let apps = 0;
  if (owned?.length) {
    const { count } = await supabase.from("team_applications").select("id", { count: "exact", head: true }).in("team_id", owned.map((t) => t.id)).eq("status", "pending");
    apps = count ?? 0;
  }
  const counts = { "/teams/invitations": (invites.count ?? 0) + apps };

  return (
    <div className="app-shell">
      <div className="app-shell__side"><Sidebar counts={counts} admin={admin} /></div>
      <div className="app-shell__main">
        <div className="app-shell__top">
          <TopBar name={profile.full_name ?? user.email ?? ""} email={user.email ?? ""} edu={profile.education_level}
            notifications={notifs.data ?? []} unread={unread.count ?? 0} admin={admin} counts={counts}
            signOut={signOut} markAll={markAllNotificationsRead} />
        </div>
        <main className="app-content" id="main">{children}</main>
        <div className="app-shell__mobile"><MobileNav /></div>
      </div>
      <RevealOnScroll />
    </div>
  );
}
