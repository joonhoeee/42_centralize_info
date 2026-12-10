import { clearAll } from "@/lib/ft/cache";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const ft = vi.hoisted(() => ({ get: vi.fn(), getAll: vi.fn(), asUser: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value, getUserAccessToken: async () => null }));
vi.mock("@/lib/ft", () => ({ ft }));

import { GET } from "@/app/api/peers/route";

const STATUSES = "in_progress,waiting_for_correction,searching_a_group";
const cadet = (id: number, login: string) => ({ user: { id, login, image: null } });

beforeEach(() => {
  clearAll();
  session.value = { userId: 101, login: "alice" };
  ft.getAll.mockReset();
});

test("no session → 401", async () => {
  session.value = null;
  expect((await GET()).status).toBe(401);
  expect(ft.getAll).not.toHaveBeenCalled();
});

test("loads active cadets, then their current projects, and caches for the hour", async () => {
  ft.getAll.mockImplementation(async (path: string) =>
    path === "/cursus/21/cursus_users" ? [cadet(1, "alice")] : [{ status: "in_progress", cursus_ids: [21], project: { name: "minishell" }, user: { id: 1 } }],
  );
  const body = await (await GET()).json();
  await GET();
  expect(ft.getAll).toHaveBeenCalledTimes(2);
  expect(ft.getAll).toHaveBeenNthCalledWith(1, "/cursus/21/cursus_users", { "filter[campus_id]": "34", "filter[active]": "true" });
  expect(ft.getAll).toHaveBeenNthCalledWith(2, "/projects_users", { "filter[user_id]": "1", "filter[status]": STATUSES });
  expect(body.stale).toBe(false);
  expect(body.data).toEqual([{ project: "minishell", cadets: [{ login: "alice", photo: null }] }]);
});

test("250 cadets → three projects_users batches of 100, 100, 50 ids", async () => {
  const many = Array.from({ length: 250 }, (_, i) => cadet(i + 1, `c${i + 1}`));
  ft.getAll.mockImplementation(async (path: string) => (path === "/cursus/21/cursus_users" ? many : []));
  await GET();
  const batches = ft.getAll.mock.calls.filter(([path]) => path === "/projects_users").map(([, p]) => p["filter[user_id]"].split(",").length);
  expect(batches).toEqual([100, 100, 50]);
});
