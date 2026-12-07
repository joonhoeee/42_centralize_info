import { clearAll } from "@/lib/ft/cache";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const ft = vi.hoisted(() => ({ get: vi.fn(), getAll: vi.fn(), asUser: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value, getUserAccessToken: async () => null }));
vi.mock("@/lib/ft", () => ({ ft }));

import { GET } from "@/app/api/search/route";

const search = (q: string) => GET(new Request("http://localhost/api/search?q=" + encodeURIComponent(q)));
const rows = [
  { id: 1, login: "alice", usual_full_name: "Alice Tan", phone: "hidden", email: "a@example.com" },
  { id: 2, login: "alina", displayname: "Alina Wong" },
];

beforeEach(() => {
  clearAll();
  session.value = { userId: 101, login: "alice" };
  ft.get.mockReset();
});

test("no session → 401 and 42 is not called", async () => {
  session.value = null;
  expect((await search("al")).status).toBe(401);
  expect(ft.get).not.toHaveBeenCalled();
});

test("asks 42 for KL logins starting with what was typed, and returns only login and name", async () => {
  ft.get.mockResolvedValue(rows);
  const res = await search(" AL ");
  expect(res.status).toBe(200);
  expect(ft.get).toHaveBeenCalledWith("/campus/34/users", { "range[login]": "al,alzzzzzzzz", sort: "login", "page[size]": "8" });
  expect((await res.json()).data).toEqual([
    { login: "alice", fullName: "Alice Tan" },
    { login: "alina", fullName: "Alina Wong" },
  ]);
});

test("fewer than two letters, or characters a login cannot have → empty list without calling 42", async () => {
  for (const q of ["a", "", "a b", "al,zz"]) {
    const res = await search(q);
    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual([]);
  }
  expect(ft.get).not.toHaveBeenCalled();
});

test("the same letters typed again within ten minutes do not call 42 again", async () => {
  ft.get.mockResolvedValue(rows);
  await search("al");
  await search("AL");
  expect(ft.get).toHaveBeenCalledTimes(1);
});
