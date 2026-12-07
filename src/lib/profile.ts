import type { FinishedProject } from "./types";

/** A projects_users entry as the 42 API returns it (only the fields we use). */
export type RawProjectUser = {
  status: string;
  "validated?": boolean | null;
  final_mark: number | null;
  marked_at: string | null;
  project: { name: string };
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

const IN_PROGRESS = new Set(["in_progress", "waiting_for_correction", "searching_a_group"]);

export function splitProjects(list: RawProjectUser[]): { inProgress: string[]; finished: FinishedProject[] } {
  const inProgress = list.filter((p) => IN_PROGRESS.has(p.status)).map((p) => p.project.name);
  const finished = list
    .filter((p) => p.status === "finished")
    .map((p) => ({ name: p.project.name, mark: p.final_mark, passed: p["validated?"] === true, markedAt: p.marked_at }))
    .sort((a, b) => (b.markedAt ?? "").localeCompare(a.markedAt ?? ""));
  return { inProgress, finished };
}

/**
 * For search-as-you-type: the span of logins that start with what was typed, in the form 42's
 * `range[login]` filter takes. Null when there are fewer than two characters or the text
 * holds something a login cannot contain.
 */
export function loginRange(raw: string): { prefix: string; range: string } | null {
  const prefix = raw.trim().toLowerCase();
  if (!/^[a-z0-9-]{2,32}$/.test(prefix)) return null;
  return { prefix, range: `${prefix},${prefix}zzzzzzzz` };
}
