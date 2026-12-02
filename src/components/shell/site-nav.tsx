"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/explore", label: "การแข่งขัน", match: (p: string) => p === "/explore" || (p.startsWith("/explore/") && !p.startsWith("/explore/camps")) },
  { href: "/explore/camps", label: "ค่ายวิชาการ", match: (p: string) => p.startsWith("/explore/camps") },
  { href: "/about", label: "เกี่ยวกับเรา", match: (p: string) => p.startsWith("/about") },
];

/** Section links in the public header, with the current section highlighted. */
export function SiteNav() {
  const path = usePathname() ?? "";
  return (
    <nav className="site-nav hide-mobile" aria-label="เมนูหลัก">
      {LINKS.map((l) => {
        const on = l.match(path);
        return <Link key={l.href} href={l.href} prefetch={false} className={`site-nav__link${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>{l.label}</Link>;
      })}
    </nav>
  );
}
