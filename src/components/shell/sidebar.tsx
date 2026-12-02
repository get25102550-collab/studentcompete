"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { TOUR_OPEN_GROUP } from "./tour-events";
import { Briefcase, ChevronDown, Compass, LayoutDashboard, Settings, ShieldCheck, Sprout, Users, type LucideIcon } from "lucide-react";
import { Ico, Wordmark } from "@/components/ui/core";
import { NAV, activeHref, type NavNode } from "./nav";
import { NeuralField } from "@/components/motion/neural-field";

export const NAV_ICONS: Record<string, LucideIcon> = { dashboard: LayoutDashboard, compass: Compass, sprout: Sprout, users: Users, briefcase: Briefcase };

function Group({ node, current, counts, onNavigate }: { node: NavNode; current: string; counts: Record<string, number>; onNavigate?: () => void }) {
  const has = node.children?.some((c) => c.href === current) ?? false;
  const [open, setOpen] = useState(has);
  const I = NAV_ICONS[node.icon];
  // The onboarding tour opens a group so it can point at one of its pages.
  useEffect(() => {
    const h = (e: Event) => { if ((e as CustomEvent<string>).detail === node.id) setOpen(true); };
    window.addEventListener(TOUR_OPEN_GROUP, h);
    return () => window.removeEventListener(TOUR_OPEN_GROUP, h);
  }, [node.id]);
  if (!node.children) {
    return (
      <Link href={node.href!} data-tour={`nav:${node.href}`} className="sc-navitem" aria-current={current === node.href ? "page" : undefined} title={node.label} onClick={onNavigate}>
        <Ico icon={I} size={20} /><span className="sc-navitem__label">{node.label}</span>
      </Link>
    );
  }
  return (
    <div className="sc-navgroup">
      <button type="button" data-tour={`group:${node.id}`} className="sc-navitem" aria-expanded={open} aria-current={!open && has ? "page" : undefined} onClick={() => setOpen(!open)} title={node.label}>
        <Ico icon={I} size={20} /><span className="sc-navitem__label">{node.label}</span><Ico icon={ChevronDown} size={16} className="sc-chev" />
      </button>
      {open && (
        <div className="sc-navgroup sc-navgroup__children">
          {node.children.map((c) => (
            <Link key={c.href} href={c.href} data-tour={`nav:${c.href}`} className="sc-navitem sc-navitem--sub" aria-current={current === c.href ? "page" : undefined} onClick={onNavigate}>
              <span className="sc-navitem__label">{c.label}</span>
              {counts[c.href] ? <span className="sc-navitem__count">{counts[c.href]}</span> : null}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function Sidebar({ counts = {}, admin = false, onNavigate }: { counts?: Record<string, number>; admin?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const hrefs = NAV.flatMap((n) => (n.children ? n.children.map((c) => c.href) : [n.href!])).concat(["/settings", "/admin"]);
  const current = activeHref(pathname, hrefs);
  return (
    <aside className="sc-sidebar" aria-label="เมนูหลัก">
      <NeuralField variant="panel" shared />
      <div className="sc-sidebar__brand">
        <Link href="/dashboard" style={{ textDecoration: "none", color: "inherit" }} aria-label="StudentCompete แดชบอร์ด">
          <span className="wm-full"><Wordmark tone="dark" /></span><span className="wm-compact"><Wordmark tone="dark" compact /></span>
        </Link>
      </div>
      <nav className="sc-sidebar__nav">
        {NAV.map((n) => <Group key={n.id} node={n} current={current} counts={counts} onNavigate={onNavigate} />)}
      </nav>
      <div className="sc-sidebar__foot" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {admin && (
          <Link href="/admin" className="sc-navitem" aria-current={current === "/admin" ? "page" : undefined} title="ผู้ดูแลระบบ" onClick={onNavigate}>
            <Ico icon={ShieldCheck} size={20} /><span className="sc-navitem__label">ผู้ดูแลระบบ</span>
          </Link>
        )}
        <Link href="/settings" className="sc-navitem" aria-current={current === "/settings" ? "page" : undefined} title="ตั้งค่า" onClick={onNavigate}>
          <Ico icon={Settings} size={20} /><span className="sc-navitem__label">ตั้งค่า</span>
        </Link>
      </div>
    </aside>
  );
}
