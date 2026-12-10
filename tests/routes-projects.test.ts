import { FtError } from "@/lib/ft/client";
import { clearAll } from "@/lib/ft/cache";
import type { ProjectsPayload } from "@/lib/types";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const ft = vi.hoisted(() => ({ get: vi.fn(), getAll: vi.fn(), asUser: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value, getUserAccessToken: async () => null }));
vi.mock("@/lib/ft", () => ({ ft }));

import { GET } from "@/app/api/projects/route";
import { toAttempts } from "@/lib/projects/load";

const pu = (id: number, slug: string, status: string, validated: boolean | null, cursusIds: number[]) => ({
  status,
  "validated?": validated,
  final_mark: validated === null ? null : validated ? 100 : 0,
  marked_at: null,
  retriable_at: null,
  created_at: "2026-11-01T00:00:00Z",
  cursus_ids: cursusIds,
  project: { id, slug, name: slug },
});
const cursusUser = (id: number, name: string) => ({ cursus_id: id, begin_at: "2025-01-01T00:00:00Z", level: 4.21, blackholed_at: null, cursus: { id, name } });
const user = (cursus: unknown[], projects: unknown[]) => ({ id: 101, login: "alice", cursus_users: cursus, projects_users: projects });
const mapProjects = [
  { id: 1314, slug: "42cursus-libft", name: "Libft", project_sessions: [{ campus_id: null, cursus_id: null, solo: true, max_people: null, estimate_time: "70 hours" }] },
];
const klSessions = [{ is_subscriptable: true, solo: true, max_people: null, estimate_time: "70 hours", project: { id: 1330, slug: "libasm", name: "libasm" } }];

beforeEach(() => {
  clearAll();
  session.value = { userId: 101, login: "alice" };
  ft.get.mockReset();
  ft.getAll.mockReset();
  ft.getAll.mockImplementation(async (path: string) => (path === "/projects" ? mapProjects : path === "/project_sessions" ? klSessions : []));
});

const body = async (res: Response) => (await res.json()) as { data: ProjectsPayload; stale: boolean };

test("signed out → 401", async () => {
  session.value = null;
  expect((await GET()).status).toBe(401);
  expect(ft.get).not.toHaveBeenCalled();
});

test("returns roadmap for a 42cursus student", async () => {
  ft.get.mockResolvedValue(
    user(
      [cursusUser(21, "42cursus"), cursusUser(9, "C Piscine")],
      [pu(1314, "42cursus-libft", "finished", true, [21]), pu(1330, "libasm", "in_progress", null, [21]), pu(77, "c-00", "finished", true, [9])],
    ),
  );
  const res = await GET();
  expect(res.status).toBe(200);
  const { data } = await body(res);
  expect(data.roadmap?.cursusId).toBe(21);
  expect(data.roadmap?.ranks[0].entries[0].projects[0]).toMatchObject({ slug: "42cursus-libft", state: "passed", teamMax: 1, estimatedHours: 70 });
  expect(data.roadmap?.other.map((p) => p.slug)).toEqual(["libasm"]);
  expect(data.others.map((o) => o.cursusName)).toEqual(["C Piscine"]);
});

test("student without 42cursus → roadmap null, others has their cursus as a plain list", async () => {
  ft.get.mockResolvedValue(user([cursusUser(9, "C Piscine")], [pu(77, "c-00", "in_progress", null, [9])]));
  const { data } = await body(await GET());
  expect(data.roadmap).toBeNull();
  expect(data.others).toHaveLength(1);
  expect(data.others[0].projects.map((p) => [p.slug, p.state])).toEqual([["c-00", "in_progress"]]);
});

test("42 error after a good fetch → stale envelope with the last good data", async () => {
  vi.useFakeTimers();
  try {
    ft.get.mockResolvedValueOnce(user([cursusUser(21, "42cursus")], [])).mockRejectedValueOnce(new FtError("network", 0));
    await GET();
    vi.advanceTimersByTime(601_000);
    const res = await GET();
    expect(res.status).toBe(200);
    const b = await body(res);
    expect(b.stale).toBe(true);
    expect(b.data.roadmap?.cursusId).toBe(21);
  } finally {
    vi.useRealTimers();
  }
});

test("fetches the catalogue in batches of at most 6 slugs, covering every slug in the rank map", async () => {
  const { RANKS } = await import("@/lib/projects/ranks");
  ft.get.mockResolvedValue(user([cursusUser(21, "42cursus")], []));
  await GET();
  const batches = ft.getAll.mock.calls.filter(([path]) => path === "/projects").map(([, params]) => (params["filter[slug]"] as string).split(","));
  expect(batches.length).toBeGreaterThan(1);
  for (const b of batches) expect(b.length).toBeLessThanOrEqual(6);
  expect(batches.flat().sort()).toEqual(RANKS.flatMap((r) => r.entries.flatMap((e) => e.slugs)).sort());
});

test("toAttempts maps 42's projects_users fields", () => {
  const raw = [{ ...pu(5, "x", "finished", false, [21]), retriable_at: "2026-12-12T00:00:00Z", marked_at: "2026-12-01T00:00:00Z" }];
  expect(toAttempts(raw)).toEqual([
    { projectId: 5, status: "finished", validated: false, mark: 0, markedAt: "2026-12-01T00:00:00Z", retriableAt: "2026-12-12T00:00:00Z", createdAt: "2026-11-01T00:00:00Z", cursusIds: [21] },
  ]);
});
