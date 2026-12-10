import type { FinishedProject, ProjectGroup, ProjectRef, Suggestion } from "./types";

/** A projects_users entry as the 42 API returns it (only the fields we use). */
export type RawProjectUser = {
  status: string;
  "validated?": boolean | null;
  final_mark: number | null;
  marked_at: string | null;
  cursus_ids?: number[];
  project: { name: string; slug?: string };
};

/** Tidy what someone typed into the search box. Null means "not a possible login". */
export function cleanLogin(raw: string): string | null {
  const login = raw.trim().toLowerCase();
  return /^[a-z0-9-]{1,32}$/.test(login) ? login : null;
}

/**
 * The API gives a skill level such as 3.41 and no percentage.
 * We read it the way intra reads the main level: level 3, 41% of the way to level 4.
 * The small additions absorb floating-point noise (1.3599999999999999 is really 1.36).
 */
export function skillPercent(level: number): { whole: number; percent: number } {
  return { whole: Math.floor(level + 1e-9), percent: Math.floor(level * 100 + 1e-6) % 100 };
}

const CURSUS_42 = 21;

/** The 42cursus entry if there is one, otherwise the cursus started most recently. */
export function pickCursus<T extends { cursus_id: number; begin_at: string }>(list: T[]): T | null {
  const main = list.find((c) => c.cursus_id === CURSUS_42);
  if (main) return main;
  return [...list].sort((a, b) => b.begin_at.localeCompare(a.begin_at))[0] ?? null;
}

export const IN_PROGRESS = new Set(["in_progress", "waiting_for_correction", "searching_a_group"]);

export function splitProjects(list: RawProjectUser[]): { inProgress: ProjectRef[]; finished: FinishedProject[] } {
  const inProgress = list.filter((p) => IN_PROGRESS.has(p.status)).map((p) => ({ name: p.project.name, slug: p.project.slug }));
  const finished = list
    .filter((p) => p.status === "finished")
    .map((p) => ({ name: p.project.name, slug: p.project.slug, mark: p.final_mark, passed: p["validated?"] === true, markedAt: p.marked_at }))
    .sort((a, b) => (b.markedAt ?? "").localeCompare(a.markedAt ?? ""));
  return { inProgress, finished };
}

type Skill = { name: string; level: number };

/** The person's skills plus every other skill of their cursus at level 0, sorted by name. */
export function withAllSkills(own: Skill[], cursusSkillNames: string[]): Skill[] {
  const have = new Set(own.map((s) => s.name));
  const missing = cursusSkillNames.filter((name) => !have.has(name)).map((name) => ({ name, level: 0 }));
  return [...own, ...missing].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The person's projects, one group per cursus: 42cursus first, then the cursus started most recently.
 * Inside a group the newest result (passed or failed) is on top.
 */
export function groupProjects(
  list: RawProjectUser[],
  cursusList: { cursus_id: number; begin_at: string; cursus: { name: string } }[],
): ProjectGroup[] {
  const ordered = [...cursusList].sort(
    (a, b) => Number(b.cursus_id === CURSUS_42) - Number(a.cursus_id === CURSUS_42) || b.begin_at.localeCompare(a.begin_at),
  );
  const names = new Map(ordered.map((c) => [c.cursus_id, c.cursus.name]));
  const ids = ordered.map((c) => c.cursus_id);
  for (const p of list) for (const id of p.cursus_ids ?? []) if (!ids.includes(id)) ids.push(id);
  return ids.map((id) => ({
    cursusId: id,
    cursusName: names.get(id) ?? `Cursus ${id}`,
    ...splitProjects(list.filter((p) => p.cursus_ids?.includes(id))),
  }));
}

/** What was typed in the search box, tidied for matching. Null when there are fewer than two characters. */
export function searchText(raw: string): string | null {
  const text = raw.trim().toLowerCase().replace(/\s+/g, " ");
  return text.length >= 2 ? text : null;
}

/**
 * Students whose login or full name contains the text. Best first: login starts with it,
 * then a word of the name starts with it, then it appears anywhere; alphabetical inside each.
 */
export function matchPeople(people: Suggestion[], raw: string, limit: number): Suggestion[] {
  const text = searchText(raw);
  if (!text) return [];
  const rank = (p: Suggestion): number => {
    const name = p.fullName.toLowerCase();
    if (p.login.startsWith(text)) return 0;
    if (name.startsWith(text) || name.includes(" " + text)) return 1;
    if (p.login.includes(text) || name.includes(text)) return 2;
    return -1;
  };
  return people
    .map((p) => ({ p, r: rank(p) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.p.login.localeCompare(b.p.login))
    .slice(0, limit)
    .map((x) => x.p);
}
