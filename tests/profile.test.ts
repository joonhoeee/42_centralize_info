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
  expect(r.inProgress).toEqual(["doing", "waiting", "group"]);
  expect(r.finished).toEqual([
    { name: "fail", mark: 42, passed: false, markedAt: "2026-10-01T00:00:00Z" },
    { name: "old-pass", mark: 100, passed: true, markedAt: "2026-09-01T00:00:00Z" },
  ]);
});

import { loginRange } from "@/lib/profile";

test("loginRange: the span of logins that start with what was typed", () => {
  expect(loginRange("jo")).toEqual({ prefix: "jo", range: "jo,jozzzzzzzz" });
  expect(loginRange("  JoH ")).toEqual({ prefix: "joh", range: "joh,johzzzzzzzz" });
});

test("loginRange: too short, or not something a login can contain → null", () => {
  expect(loginRange("j")).toBeNull();
  expect(loginRange("")).toBeNull();
  expect(loginRange("jo hn")).toBeNull();
  expect(loginRange("jo,zz")).toBeNull();
  expect(loginRange("../x")).toBeNull();
});
