import { QUICK_LINKS, type QuickLink } from "@/lib/links";

// Opens in a new tab; "noopener noreferrer" stops the opened site from reaching back into this page.
function LinkButton({ link }: { link: QuickLink }) {
  return (
    <a href={link.href} target="_blank" rel="noopener noreferrer">
      <span>{link.label}</span>
      <span aria-hidden="true">↗</span>
    </a>
  );
}

/** Shortcuts down the left of the dashboard: intra first, then the daily games. */
export function QuickLinks() {
  const inGroup = (group: QuickLink["group"]) => QUICK_LINKS.filter((l) => l.group === group);
  return (
    <nav className="links" aria-label="Quick links">
      {inGroup("main").map((l) => (
        <LinkButton key={l.href} link={l} />
      ))}
      <h2>Games</h2>
      {inGroup("games").map((l) => (
        <LinkButton key={l.href} link={l} />
      ))}
    </nav>
  );
}
