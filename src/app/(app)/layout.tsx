import { requireOnboardedUser, isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/shell/sidebar";
import { TopBar } from "@/components/shell/topbar";
import { signOut } from "@/app/(auth)/actions";
import { getCatalog } from "@/lib/data/skills";
import { avatarUrl } from "@/lib/data/avatars";
import { getOptionLists } from "@/lib/catalog/options";
import { englishTitlePairsForLocale } from "@/lib/data/english-content";
import { rewritePairsForLocale } from "@/lib/thai-rewrite/english";
import { ExtraTranslations } from "@/components/i18n/translator";
import { markAllNotificationsRead, markTourSeen } from "./shared-actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  // Independent reads run together: each one is a round trip to Supabase, so
  // awaiting them one after another delayed every signed-in page.
  const [notifs, unread, invites, admin, catalog, avatar, lists, { data: owned }, titlePairs, reworded] = await Promise.all([
    supabase.from("notifications").select("id,title,body,link,read_at,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(6),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("read_at", null),
    supabase.from("team_invitations").select("id", { count: "exact", head: true }).eq("invitee_id", user.id).eq("status", "pending"),
    isAdmin(),
    getCatalog(),
    avatarUrl(profile.avatar_path),
    getOptionLists(),
    // teams I own, for the count of pending applications below
    supabase.from("teams").select("id").eq("owner_id", user.id),
    // English titles admins wrote for competitions and camps (English mode only)
    englishTitlePairsForLocale(),
    // English for Thai wording reworded on /admin/thai-rewrite (English mode only)
    rewritePairsForLocale(),
  ]);
  // Skill and domain names live in the database (admins can add skills): give the English translator their names.
  const names: Record<string, string> = {};
  for (const d of catalog.domains) { names[d.name_th] = d.name_en; for (const s of d.skills) names[s.name_th] = s.name_en; }
  Object.assign(names, lists.en);
  Object.assign(names, reworded, titlePairs);
  // pending applications to teams I own
  let apps = 0;
  if (owned?.length) {
    const { count } = await supabase.from("team_applications").select("id", { count: "exact", head: true }).in("team_id", owned.map((t) => t.id)).eq("status", "pending");
    apps = count ?? 0;
  }
  const counts = { "/teams/invitations": (invites.count ?? 0) + apps };

  return (
    <div className="app-shell">
      <ExtraTranslations pairs={names} />
      <div className="app-shell__side"><Sidebar counts={counts} admin={admin} /></div>
      <div className="app-shell__main">
        <div className="app-shell__top">
          <TopBar name={profile.full_name ?? user.email ?? ""} email={user.email ?? ""} edu={profile.education_level} avatar={avatar}
            notifications={notifs.data ?? []} unread={unread.count ?? 0} admin={admin} counts={counts}
            signOut={signOut} markAll={markAllNotificationsRead}
            userId={user.id} tourSeen={!!user.user_metadata?.onboarding_tour_seen_at} markTourSeen={markTourSeen} />
        </div>
        <main className="app-content" id="main">{children}</main>
      </div>
    </div>
  );
}
