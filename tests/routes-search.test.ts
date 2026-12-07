import { clearAll } from "@/lib/ft/cache";
import { FtError } from "@/lib/ft/client";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const ft = vi.hoisted(() => ({ get: vi.fn(), getAll: vi.fn(), asUser: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value, getUserAccessToken: async () => null }));
vi.mock("@/lib/ft", () => ({ ft }));

import { GET } from "@/app/api/search/route";

const search = (q: string) => GET(new Request("http://localhost/api/search?q=" + encodeURIComponent(q)));
const rows = [
  { id: 1, login: "atan", usual_full_name: "Alice Tan", phone: "hidden", email: "a@example.com" },
  { id: 2, login: "alina", displayname: "Alina Wong" },
  { id: 3, login: "bob", usual_full_name: "Bob Lee" },
];

beforeEach(() => {
  clearAll();
  session.value = { userId: 101, login: "alice" };
  ft.get.mockReset();
  ft.getAll.mockReset();
});

test("no session → 401 and 42 is not called", async () => {
  session.value = null;
  expect((await search("al")).status).toBe(401);
  expect(ft.getAll).not.toHaveBeenCalled();
});

test("matches on login or full name, and returns only login and name", async () => {
  ft.getAll.mockResolvedValue(rows);
  const res = await search(" ALI ");
  expect(res.status).toBe(200);
  expect(ft.getAll).toHaveBeenCalledWith("/campus/34/users", { sort: "login" });
  expect((await res.json()).data).toEqual([
    { login: "alina", fullName: "Alina Wong" },
    { login: "atan", fullName: "Alice Tan" },
  ]);
  expect((await (await search("lee")).json()).data).toEqual([{ login: "bob", fullName: "Bob Lee" }]);
});

test("the student list is loaded from 42 once, however many searches follow", async () => {
  ft.getAll.mockResolvedValue(rows);
  for (const q of ["al", "bo", "tan", "wong"]) await search(q);
  expect(ft.getAll).toHaveBeenCalledTimes(1);
});

test("fewer than two characters → empty list", async () => {
  ft.getAll.mockResolvedValue(rows);
  expect((await (await search("a")).json()).data).toEqual([]);
});

test("42 down with no list loaded → 502", async () => {
  ft.getAll.mockRejectedValue(new FtError("network", 0));
  expect((await search("al")).status).toBe(502);
});
