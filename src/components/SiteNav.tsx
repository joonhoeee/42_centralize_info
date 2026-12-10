"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [
  { href: "/", label: "Dashboard" },
  { href: "/projects", label: "Projects" },
  { href: "/map", label: "Cluster map" },
  { href: "/leaderboard", label: "Leaderboard" },
];

/** The site's own pages. The one you are on is marked. */
export function SiteNav() {
  const path = usePathname();
  return (
    <nav className="site-nav" aria-label="Pages">
      {PAGES.map((p) => (
        <Link key={p.href} href={p.href} aria-current={path === p.href ? "page" : undefined}>
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
