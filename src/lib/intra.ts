// Addresses of project pages on intra, built from 42's project slug (never from the name).
const PROJECTS = "https://projects.intra.42.fr";

/** A project's own page on intra. */
export function projectPageUrl(slug: string): string {
  return `${PROJECTS}/projects/${encodeURIComponent(slug)}`;
}

/** One person's page for a project on intra: their team, marks and evaluations. */
export function userProjectUrl(slug: string, login: string): string {
  return `${PROJECTS}/${encodeURIComponent(slug)}/${encodeURIComponent(login)}`;
}
