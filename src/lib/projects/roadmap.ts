// Turns 42's project catalogue, a student's attempts and the rank map into the Projects page's roadmap.
// Pure: no fetching here (that is load.ts).
import { RANKS, type Rank } from "./ranks";

export type ProjectState = "passed" | "failed" | "in_progress" | "waiting_for_defense" | "available" | "locked";
/** A project as 42 runs it for 42cursus: its team size (1 = solo) and estimated hours, when 42 says. */
export type CatalogueProject = { id: number; slug: string; name: string; teamMax: number | null; estimatedHours: number | null };
/** One projects_users row, trimmed. A student can have several for one project (retries). */
export type Attempt = {
  projectId: number;
  status: string;
  validated: boolean | null;
  mark: number | null;
  markedAt: string | null;
  retriableAt: string | null;
  createdAt: string;
  cursusIds: number[];
};
export type RoadmapProject = {
  id: number;
  slug: string;
  name: string;
  state: ProjectState;
  mark: number | null;
  markedAt: string | null;
  /** When the current attempt started, for projects in progress or waiting for defenses. */
  since: string | null;
  retriable: boolean;
  retriableAt: string | null;
  teamMax: number | null;
  estimatedHours: number | null;
  intraUrl: string;
};
export type RoadmapRank = { rank: number; unlocked: boolean; entries: { group: boolean; projects: RoadmapProject[] }[] };
export type Roadmap = {
  cursusId: number;
  cursusName: string;
  /** 42 closed this cursus (it ended, or the student was blackholed): nothing in it can be started. */
  ended: boolean;
  level: number | null;
  blackholedAt: string | null;
  currentRank: number;
  passed: number;
  total: number;
  ranks: RoadmapRank[];
  other: RoadmapProject[];
};
export type PlainList = { cursusId: number; cursusName: string; projects: RoadmapProject[] };

export const intraUrl = (slug: string) => `https://projects.intra.42.fr/projects/${slug}`;

const IN_PROGRESS = new Set(["in_progress", "searching_a_group", "creating_group"]);

/** A project's state from its newest attempt, or from whether its rank is open when there is none. */
export function stateOf(attempt: Attempt | undefined, unlocked: boolean): ProjectState {
  if (!attempt) return unlocked ? "available" : "locked";
  if (attempt.status === "finished") return attempt.validated ? "passed" : "failed";
  if (attempt.status === "waiting_for_correction") return "waiting_for_defense";
  if (IN_PROGRESS.has(attempt.status)) return "in_progress";
  return unlocked ? "available" : "locked";
}

/** The newest attempt per project. */
function newest(attempts: Attempt[]): Map<number, Attempt> {
  const latest = new Map<number, Attempt>();
  for (const a of attempts) {
    const seen = latest.get(a.projectId);
    if (!seen || a.createdAt > seen.createdAt) latest.set(a.projectId, a);
  }
  return latest;
}

function toProject(p: { id: number; slug: string; name: string; teamMax?: number | null; estimatedHours?: number | null }, a: Attempt | undefined, unlocked: boolean, now: Date): RoadmapProject {
  const state = stateOf(a, unlocked);
  const retriableAt = a?.retriableAt ?? null;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    state,
    mark: a?.mark ?? null,
    markedAt: a?.markedAt ?? null,
    since: state === "in_progress" || state === "waiting_for_defense" ? (a?.createdAt ?? null) : null,
    retriable: state === "failed" && (retriableAt === null || new Date(retriableAt) <= now),
    retriableAt,
    teamMax: p.teamMax ?? null,
    estimatedHours: p.estimatedHours ?? null,
    intraUrl: intraUrl(p.slug),
  };
}

/** The 42cursus roadmap. Null for a student who is not in 42cursus. */
export function buildRoadmap(input: {
  catalogue: CatalogueProject[];
  attempts: Attempt[];
  cursus: { id: number; name: string; level: number | null; blackholedAt: string | null; ended?: boolean } | null;
  now: Date;
  ranks?: Rank[];
}): Roadmap | null {
  const { catalogue, cursus, now } = input;
  if (!cursus) return null;
  const bySlug = new Map(catalogue.map((p) => [p.slug, p]));
  const latest = newest(input.attempts);
  const ended = cursus.ended ?? false;
  const mapped = new Set<string>();
  let unlocked = true;
  let currentRank = 0;
  let passed = 0;
  let total = 0;
  const ranks: RoadmapRank[] = [];
  for (const rank of input.ranks ?? RANKS) {
    const open: boolean = unlocked;
    if (open) currentRank = rank.rank;
    let allPassed = true;
    const entries: RoadmapRank["entries"] = [];
    for (const entry of rank.entries) {
      entry.slugs.forEach((s) => mapped.add(s));
      const projects = entry.slugs.flatMap((s) => {
        const p = bySlug.get(s);
        return p ? [toProject(p, latest.get(p.id), open && !ended, now)] : [];
      });
      if (!projects.length) continue; // not run at KL
      const done = projects.some((p) => p.state === "passed");
      total += 1;
      if (done) passed += 1;
      else allPassed = false;
      entries.push({ group: entry.slugs.length > 1, projects });
    }
    ranks.push({ rank: rank.rank, unlocked: open, entries });
    unlocked = open && allPassed;
  }
  // Only what the student actually attempted in this cursus: 42's list also holds piscines, internships and retired
  // projects, and with no unlock rule for them a bare chip would wrongly read "can register".
  const inCursus = newest(input.attempts.filter((a) => a.cursusIds.includes(cursus.id)));
  const other = catalogue.filter((p) => !mapped.has(p.slug) && inCursus.has(p.id)).map((p) => toProject(p, inCursus.get(p.id), true, now));
  return { cursusId: cursus.id, cursusName: cursus.name, ended, level: cursus.level, blackholedAt: cursus.blackholedAt, currentRank, passed, total, ranks, other };
}

/** Another cursus (a Piscine, say): just the projects the student attempted, with their state. */
export function buildPlainList(cursus: { id: number; name: string }, attempts: Attempt[], names: Map<number, { slug: string; name: string }>): PlainList {
  const now = new Date();
  const projects = [...newest(attempts.filter((a) => a.cursusIds.includes(cursus.id))).values()].flatMap((a) => {
    const n = names.get(a.projectId);
    return n ? [toProject({ id: a.projectId, ...n }, a, true, now)] : [];
  });
  return { cursusId: cursus.id, cursusName: cursus.name, projects };
}
