import { projectPageUrl, userProjectUrl } from "@/lib/intra";

/**
 * A project's name, linking to intra in a new tab: to `login`'s page for it when given, else to the project's own page.
 * Without a slug there is nothing safe to link to, so the name is plain text.
 */
export function ProjectName({ name, slug, login }: { name: string; slug?: string; login?: string }) {
  if (!slug) return <>{name}</>;
  return (
    <a className="project-link" href={login ? userProjectUrl(slug, login) : projectPageUrl(slug)} target="_blank" rel="noreferrer">
      {name}
    </a>
  );
}
