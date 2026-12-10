import { buildPlainList, buildRoadmap, intraUrl, stateOf, type Attempt, type CatalogueProject } from "@/lib/projects/roadmap";
import type { Rank } from "@/lib/projects/ranks";

const now = new Date("2026-12-10T00:00:00Z");
const cat = (id: number, slug: string): CatalogueProject => ({ id, slug, name: slug.toUpperCase(), teamMax: 1, estimatedHours: 10 });
const catalogue = [cat(1, "libft"), cat(2, "printf"), cat(3, "gnl"), cat(4, "pipex"), cat(5, "minitalk"), cat(6, "philo"), cat(9, "libasm")];
const ranks: Rank[] = [
  { rank: 0, entries: [{ slugs: ["libft"] }] },
  { rank: 1, entries: [{ slugs: ["printf"] }, { slugs: ["gnl"] }, { slugs: ["pipex", "minitalk"] }, { slugs: ["not-at-kl"] }] },
  { rank: 2, entries: [{ slugs: ["philo"] }] },
];
const cursus = { id: 21, name: "42cursus", level: 4.21, blackholedAt: null };
let seq = 0;
const attempt = (projectId: number, status: string, validated: boolean | null = null, extra: Partial<Attempt> = {}): Attempt => ({
  projectId,
  status,
  validated,
  mark: validated === null ? null : validated ? 100 : 0,
  markedAt: null,
  retriableAt: null,
  createdAt: `2026-11-${String(10 + seq++).padStart(2, "0")}T00:00:00Z`,
  cursusIds: [21],
  ...extra,
});
const build = (attempts: Attempt[]) => buildRoadmap({ catalogue, attempts, cursus, now, ranks })!;
const find = (r: ReturnType<typeof build>, slug: string) =>
  [...r.ranks.flatMap((k) => k.entries.flatMap((e) => e.projects)), ...r.other].find((p) => p.slug === slug)!;

test("stateOf maps 42's statuses and the lock", () => {
  expect(stateOf(attempt(1, "finished", true), true)).toBe("passed");
  expect(stateOf(attempt(1, "finished", false), true)).toBe("failed");
  expect(stateOf(attempt(1, "waiting_for_correction"), true)).toBe("waiting_for_defense");
  for (const s of ["in_progress", "searching_a_group", "creating_group"]) expect(stateOf(attempt(1, s), true)).toBe("in_progress");
  expect(stateOf(undefined, true)).toBe("available");
  expect(stateOf(undefined, false)).toBe("locked");
});

test("rank 0 is always unlocked; rank 1 unlocks only when every rank-0 entry is passed", () => {
  const fresh = build([]);
  expect(fresh.ranks.map((r) => r.unlocked)).toEqual([true, false, false]);
  expect(find(fresh, "libft").state).toBe("available");
  expect(find(fresh, "printf").state).toBe("locked");
  const after = build([attempt(1, "finished", true)]);
  expect(after.ranks.map((r) => r.unlocked)).toEqual([true, true, false]);
  expect(find(after, "printf").state).toBe("available");
});

test("a pick-one group counts as passed when any member passed; two passed members still count once", () => {
  const base = [attempt(1, "finished", true), attempt(2, "finished", true), attempt(3, "finished", true)];
  expect(build([...base, attempt(5, "finished", true)]).ranks[2].unlocked).toBe(true);
  const both = build([...base, attempt(4, "finished", true), attempt(5, "finished", true)]);
  expect(both.ranks[2].unlocked).toBe(true);
  expect(both.passed).toBe(4);
  expect(find(both, "pipex").state).toBe("passed");
  expect(find(both, "minitalk").state).toBe("passed");
  expect(both.ranks[1].entries.find((e) => e.group)!.projects.map((p) => p.slug)).toEqual(["pipex", "minitalk"]);
});

test("the newest attempt (by createdAt) decides the state", () => {
  const r = build([attempt(1, "finished", false), attempt(1, "in_progress")]);
  expect(find(r, "libft").state).toBe("in_progress");
  expect(find(r, "libft").since).not.toBeNull();
});

test("failed is retriable only once retriableAt <= now", () => {
  const later = build([attempt(1, "finished", false, { retriableAt: "2026-12-12T00:00:00Z" })]);
  expect(find(later, "libft")).toMatchObject({ state: "failed", retriable: false, retriableAt: "2026-12-12T00:00:00Z" });
  const ready = build([attempt(1, "finished", false, { retriableAt: "2026-12-09T00:00:00Z" })]);
  expect(find(ready, "libft").retriable).toBe(true);
});

test("map slugs missing from the catalogue are skipped; other lists only unmapped 42cursus projects the student attempted", () => {
  const r = build([]);
  expect(r.ranks[1].entries).toHaveLength(3);
  expect(r.other).toEqual([]);
  expect(build([attempt(9, "in_progress")]).other.map((p) => [p.slug, p.state])).toEqual([["libasm", "in_progress"]]);
  expect(build([attempt(9, "finished", true, { cursusIds: [3] })]).other).toEqual([]);
});

test("currentRank is the highest unlocked rank; passed/total count projects in the map that KL runs (a group counts as one)", () => {
  const r = build([attempt(1, "finished", true), attempt(2, "finished", true)]);
  expect(r.currentRank).toBe(1);
  expect(r.passed).toBe(2);
  expect(r.total).toBe(5);
});

test("an ended 42cursus shows no project as available and says it ended", () => {
  const r = buildRoadmap({ catalogue, attempts: [attempt(1, "finished", true)], cursus: { ...cursus, ended: true }, now, ranks })!;
  expect(r.ended).toBe(true);
  expect(find(r, "printf").state).toBe("locked");
  expect(find(r, "libft").state).toBe("passed");
  expect(build([]).ended).toBe(false);
});

test("buildRoadmap returns null when cursus is null", () => {
  expect(buildRoadmap({ catalogue, attempts: [], cursus: null, now, ranks })).toBeNull();
});

test("buildPlainList lists a cursus's attempted projects with their state", () => {
  const list = buildPlainList({ id: 9, name: "C Piscine" }, [attempt(77, "finished", true, { cursusIds: [9] })], new Map([[77, { slug: "c-00", name: "C 00" }]]));
  expect(list).toMatchObject({ cursusId: 9, cursusName: "C Piscine" });
  expect(list.projects.map((p) => [p.slug, p.state])).toEqual([["c-00", "passed"]]);
});

test("intraUrl links to the project's intra page", () => {
  expect(intraUrl("libft")).toBe("https://projects.intra.42.fr/projects/libft");
});
