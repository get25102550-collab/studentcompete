"use client";
import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Briefcase, ChevronDown, ChevronRight, GraduationCap, LogOut, Menu, School, Settings, UserPlus, UserRound } from "lucide-react";
import { Avatar, Ico } from "@/components/ui/core";
import { relative } from "@/lib/format";
import { Sidebar } from "./sidebar";
import { sectionCrumb, sectionTitle } from "./nav";
import { ThemeChoice, ThemeToggle } from "./theme-toggle";
import { Tour, TourButton, useTour } from "./tour";

type Notif = { id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

function useOutside(ref: React.RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [ref, close]);
}

function Notifications({ items, unread, markAll }: { items: Notif[]; unread: number; markAll: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useOutside(ref, () => setOpen(false));
  return (
    <div className="sc-menu-wrap" ref={ref}>
      <button type="button" className="sc-btn sc-btn--ghost sc-iconbtn" aria-label={`การแจ้งเตือน ${unread ? `(${unread} ยังไม่อ่าน)` : ""}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} style={{ position: "relative" }}>
        <Ico icon={Bell} size={20} />
        {unread > 0 && <span className="sc-dot" aria-hidden="true" />}
      </button>
      {open && (
        <div className="sc-menu sc-notif" role="menu" data-pop>
          <div className="sc-notif__head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 10px" }}>
            <strong style={{ fontSize: 14 }}>การแจ้งเตือน</strong>
            {unread > 0 && <button type="button" className="sc-btn sc-btn--ghost sc-btn--sm" onClick={async () => { await markAll(); router.refresh(); }}>อ่านทั้งหมด</button>}
          </div>
          {items.length === 0 && <p className="sc-body-sm sc-muted" style={{ padding: "8px 10px 14px", margin: 0 }}>ยังไม่มีการแจ้งเตือน</p>}
          {items.map((n) => (
            <Link key={n.id} href={n.link ?? "/notifications"} className="sc-notif__item sc-menu__item" role="menuitem" onClick={() => setOpen(false)}
              style={{ alignItems: "flex-start", padding: "10px", minHeight: 0, flexDirection: "column", gap: 2 }}>
              <span className="sc-notif__title" style={{ fontSize: 13, fontWeight: n.read_at ? 400 : 600, display: "flex", gap: 6 }}>
                {!n.read_at && <span className="sc-notif__unread" aria-label="ยังไม่อ่าน" />}{n.title}
              </span>
              <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{relative(n.created_at)}</span>
            </Link>
          ))}
          <div className="sc-menu__sep" />
          <Link href="/notifications" className="sc-menu__item" onClick={() => setOpen(false)}>ดูทั้งหมด</Link>
        </div>
      )}
    </div>
  );
}

function UserMenu({ name, email, edu, avatar, signOut }: { name: string; email: string; edu: string | null; avatar: string | null; signOut: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false));
  return (
    <div className="sc-menu-wrap" ref={ref}>
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label="เมนูบัญชี" className="sc-btn sc-btn--ghost" style={{ padding: "0 6px", gap: 8 }}>
        <Avatar name={name} src={avatar} size={32} /><span className="hide-mobile" style={{ display: "inline-flex" }}><Ico icon={ChevronDown} size={14} /></span>
      </button>
      {open && (
        <div className="sc-menu" role="menu" data-pop>
          <div style={{ padding: "10px 10px 8px", display: "flex", gap: 10, alignItems: "center" }}>
            <Avatar name={name} src={avatar} size={36} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "var(--color-text-heading)" }}>{name}</div>
              <div style={{ fontSize: 12, color: "var(--color-text-muted)", overflow: "hidden", textOverflow: "ellipsis" }} data-testid="menu-email">{email}</div>
            </div>
          </div>
          {edu && (
            <div style={{ padding: "0 10px 8px" }}>
              <span className="sc-badge sc-badge--neutral sc-badge--sm"><Ico icon={edu === "university" ? GraduationCap : School} size={12} />{edu === "university" ? "นักศึกษามหาวิทยาลัย" : "นักเรียนมัธยม"}</span>
            </div>
          )}
          <div className="sc-menu__sep" />
          <Link href="/profile" role="menuitem" className="sc-menu__item" onClick={() => setOpen(false)}><Ico icon={UserRound} />โปรไฟล์นักเรียน</Link>
          <Link href="/portfolio" role="menuitem" className="sc-menu__item" onClick={() => setOpen(false)}><Ico icon={Briefcase} />พอร์ตโฟลิโอ</Link>
          <Link href="/referrals" role="menuitem" className="sc-menu__item" onClick={() => setOpen(false)}><Ico icon={UserPlus} />ชวนเพื่อน</Link>
          <Link href="/settings" role="menuitem" className="sc-menu__item" onClick={() => setOpen(false)}><Ico icon={Settings} />ตั้งค่า</Link>
          <div className="sc-menu__sep" />
          <div style={{ padding: "6px 10px" }} className="stack-sm">
            <span className="sc-body-sm sc-muted">ธีมสี</span>
            <ThemeChoice />
            <div className="row" style={{ justifyContent: "space-between" }}><span className="sc-body-sm sc-muted">ภาษา</span><LanguageSwitch /></div>
          </div>
          <div className="sc-menu__sep" />
          <form action={signOut}><button type="submit" role="menuitem" className="sc-menu__item" style={{ width: "100%" }}><Ico icon={LogOut} />ออกจากระบบ</button></form>
        </div>
      )}
    </div>
  );
}

export function TopBar(props: { name: string; email: string; edu: string | null; avatar?: string | null; notifications: Notif[]; unread: number; admin: boolean;
  signOut: () => Promise<void>; markAll: () => Promise<void>; counts: Record<string, number>;
  userId: string; tourSeen: boolean; markTourSeen: () => Promise<void> }) {
  // The drawer remembers the path it was opened on, so it closes itself after navigation.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const pathname = usePathname();
  const drawer = drawerPath === pathname;
  const crumb = sectionCrumb(pathname);
  const setDrawer = useCallback((open: boolean) => setDrawerPath(open ? pathname : null), [pathname]);
  const tour = useTour({ userId: props.userId, seen: props.tourSeen, markSeen: props.markTourSeen, setDrawer });
  return (
    <>
      <header className="sc-topnav">
        <button type="button" className="sc-btn sc-btn--ghost sc-iconbtn show-mobile" aria-label="เปิดเมนู" onClick={() => setDrawer(true)}><Ico icon={Menu} size={20} /></button>
        {/* On a phone the help button sits beside ☰ so the centred page title keeps equal room on both sides. */}
        <TourButton onClick={tour.start} className="show-mobile" />
        <span className="sc-topnav__title show-mobile">{sectionTitle(pathname)}</span>
        <nav className="sc-topnav__crumb hide-mobile" aria-label="ตำแหน่งปัจจุบัน">
          {crumb.group && <><span>{crumb.group}</span><Ico icon={ChevronRight} size={14} /></>}
          <strong aria-current="page">{crumb.page}</strong>
        </nav>
        <div className="sc-topnav__actions">
          <TourButton onClick={tour.start} className="hide-mobile" />
          <ThemeToggle className="hide-mobile" />
          <LanguageSwitch compact className="hide-mobile" />
          <Notifications items={props.notifications} unread={props.unread} markAll={props.markAll} />
          <UserMenu name={props.name} email={props.email} edu={props.edu} avatar={props.avatar ?? null} signOut={props.signOut} />
        </div>
      </header>
      {drawer && (
        <div className="drawer" onClick={() => setDrawer(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ height: "100%" }}><Sidebar counts={props.counts} admin={props.admin} onNavigate={() => setDrawer(false)} /></div>
        </div>
      )}
      <Tour step={tour.step} setStep={tour.setStep} end={tour.end} setDrawer={setDrawer} />
    </>
  );
}
