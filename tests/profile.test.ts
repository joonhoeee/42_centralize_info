import { cleanLogin, skillPercent, pickCursus, splitProjects } from "@/lib/profile";

test("cleanLogin", () => {
  expect(cleanLogin("  JoHiew ")).toBe("johiew");
  expect(cleanLogin("hbinti-d")).toBe("hbinti-d");
  for (const bad of ["", "   ", "../x", "a b", "a/b", "a?b=1", "x".repeat(33)]) expect(cleanLogin(bad)).toBeNull();
});

test("skillPercent is the decimal part, safe against float noise", () => {
  expect(skillPercent(3.41)).toEqual({ whole: 3, percent: 41 });
  expect(skillPercent(1.6400000000000001)).toEqual({ whole: 1, percent: 64 });
  expect(skillPercent(1.3599999999999999)).toEqual({ whole: 1, percent: 36 });
  expect(skillPercent(2.999)).toEqual({ whole: 2, percent: 99 });
  expect(skillPercent(0)).toEqual({ whole: 0, percent: 0 });
});

test("pickCursus prefers 42cursus, else the most recently started, else null", () => {
  const a = { cursus_id: 9, begin_at: "2026-06-01T00:00:00Z" };
  const b = { cursus_id: 21, begin_at: "2026-08-01T00:00:00Z" };
  const c = { cursus_id: 3, begin_at: "2026-09-01T00:00:00Z" };
  expect(pickCursus([a, b, c])).toBe(b);
  expect(pickCursus([a, c])).toBe(c);
  expect(pickCursus([])).toBeNull();
});

test("splitProjects keeps failed ones and orders finished newest first", () => {
  const p = (name: string, status: string, v: boolean | null, mark: number | null, at: string | null) => ({
    status,
    "validated?": v,
    final_mark: mark,
    marked_at: at,
    project: { name },
  });
  const r = splitProjects([
    p("old-pass", "finished", true, 100, "2026-09-01T00:00:00Z"),
    p("fail", "finished", false, 42, "2026-10-01T00:00:00Z"),
    p("doing", "in_progress", null, null, null),
    p("waiting", "waiting_for_correction", null, null, null),
    p("group", "searching_a_group", null, null, null),
    p("parent", "parent", null, null, null),
  ]);
  expect(r.inProgress.map((x) => x.name)).toEqual(["doing", "waiting", "group"]);
  expect(r.finished).toEqual([
    { name: "fail", mark: 42, passed: false, markedAt: "2026-10-01T00:00:00Z" },
    { name: "old-pass", mark: 100, passed: true, markedAt: "2026-09-01T00:00:00Z" },
  ]);
});

import { groupProjects, matchPeople, searchText, withAllSkills } from "@/lib/profile";

test("splitProjects keeps 42's slug on in-progress and finished projects; none sent → none kept", () => {
  const row = (name: string, status: string, slug?: string) => ({ status, "validated?": true, final_mark: 100, marked_at: "2026-10-01T00:00:00Z", project: { name, slug } });
  const r = splitProjects([row("minishell", "in_progress", "42cursus-minishell"), row("Libft", "finished", "libft"), row("Old", "finished")]);
  expect(r.inProgress).toEqual([{ name: "minishell", slug: "42cursus-minishell" }]);
  expect(r.finished.map((f) => f.slug)).toEqual(["libft", undefined]);
});

test("withAllSkills: every skill of the cursus, with 0 for the ones not started, sorted by name", () => {
  expect(withAllSkills([{ name: "Rigor", level: 2.5 }, { name: "Unix", level: 1 }], ["Web", "Rigor", "Algorithms & AI", "Unix"])).toEqual([
    { name: "Algorithms & AI", level: 0 },
    { name: "Rigor", level: 2.5 },
    { name: "Unix", level: 1 },
    { name: "Web", level: 0 },
  ]);
});

test("withAllSkills: a skill the person has that the cursus list lacks is kept; an empty list changes nothing", () => {
  expect(withAllSkills([{ name: "Old skill", level: 1 }], ["Rigor"]).map((s) => s.name)).toEqual(["Old skill", "Rigor"]);
  expect(withAllSkills([{ name: "Rigor", level: 2 }], [])).toEqual([{ name: "Rigor", level: 2 }]);
});

const pu = (name: string, status: string, cursus: number[], at: string | null, v: boolean | null = true) => ({
  status,
  "validated?": v,
  final_mark: v === null ? null : v ? 100 : 30,
  marked_at: at,
  cursus_ids: cursus,
  project: { name },
});
const cursusList = [
  { cursus_id: 9, begin_at: "2026-06-01T00:00:00Z", cursus: { name: "C Piscine" } },
  { cursus_id: 21, begin_at: "2026-08-01T00:00:00Z", cursus: { name: "42cursus" } },
  { cursus_id: 66, begin_at: "2026-07-01T00:00:00Z", cursus: { name: "C-Piscine-Reloaded" } },
];

test("groupProjects: one group per cursus, 42cursus first then the most recently started; newest result on top", () => {
  const groups = groupProjects(
    [
      pu("Libft", "finished", [21], "2026-09-01T00:00:00Z"),
      pu("ft_printf", "finished", [21], "2026-10-01T00:00:00Z", false),
      pu("A-Maze-ing", "in_progress", [21], null, null),
      pu("Shell 00", "finished", [9], "2026-06-05T00:00:00Z"),
      pu("Parent", "parent", [21], null, null),
    ],
    cursusList,
  );
  expect(groups.map((g) => [g.cursusId, g.cursusName])).toEqual([[21, "42cursus"], [66, "C-Piscine-Reloaded"], [9, "C Piscine"]]);
  expect(groups[0].inProgress.map((x) => x.name)).toEqual(["A-Maze-ing"]);
  expect(groups[0].finished.map((f) => [f.name, f.passed])).toEqual([["ft_printf", false], ["Libft", true]]);
  expect(groups[1]).toMatchObject({ inProgress: [], finished: [] });
  expect(groups[2].finished.map((f) => f.name)).toEqual(["Shell 00"]);
});

test("groupProjects: a project of a cursus the person is not listed in still gets a group; no cursus_ids → skipped quietly", () => {
  const groups = groupProjects([pu("Odd", "finished", [77], "2026-09-01T00:00:00Z"), { ...pu("Bare", "finished", [], null), cursus_ids: undefined }], cursusList);
  expect(groups.map((g) => g.cursusName)).toEqual(["42cursus", "C-Piscine-Reloaded", "C Piscine", "Cursus 77"]);
  expect(groups[3].finished.map((f) => f.name)).toEqual(["Odd"]);
});

test("searchText: trimmed, lower-cased, single spaces; under two characters → null", () => {
  expect(searchText("  Alice   TAN ")).toBe("alice tan");
  expect(searchText("a")).toBeNull();
  expect(searchText("   ")).toBeNull();
});

const people = [
  { login: "atan", fullName: "Alice Tan" },
  { login: "bob", fullName: "Bob Lee Tan" },
  { login: "carol", fullName: "Carol Stanley" },
  { login: "tania", fullName: "Dee Wong" },
  { login: "zed", fullName: "Zed Ali" },
];

test("matchPeople: finds by login or by any part of the full name, best matches first", () => {
  // login starts with it, then a name word starts with it, then it appears inside a login or name
  expect(matchPeople(people, "tan", 8).map((p) => p.login)).toEqual(["tania", "atan", "bob", "carol"]);
  expect(matchPeople(people, "Alice T", 8).map((p) => p.login)).toEqual(["atan"]);
  expect(matchPeople(people, "lee tan", 8).map((p) => p.login)).toEqual(["bob"]);
  expect(matchPeople(people, "xyz", 8)).toEqual([]);
});

test("matchPeople: keeps to the limit, and ignores text under two characters", () => {
  expect(matchPeople(people, "tan", 2)).toHaveLength(2);
  expect(matchPeople(people, "t", 8)).toEqual([]);
});
