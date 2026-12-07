import { FtError } from "@/lib/ft/client";
import { cached, clearAll } from "@/lib/ft/cache";

const state = vi.hoisted(() => ({
  session: { userId: 101, login: "alice" } as { userId: number; login: string } | null,
  userToken: { accessToken: "user-tok" } as { accessToken: string; setCookie?: string } | null,
}));
const user = vi.hoisted(() => ({ post: vi.fn(), delete: vi.fn() }));
const ft = vi.hoisted(() => ({ get: vi.fn(), getAll: vi.fn(), asUser: vi.fn() }));
vi.mock("@/lib/session", () => ({
  requireSession: async () => state.session,
  getUserAccessToken: async () => state.userToken,
}));
vi.mock("@/lib/ft", () => ({ ft }));

import { POST } from "@/app/api/exams/[id]/register/route";

const call = (id: string, body?: unknown) =>
  POST(new Request("http://localhost/api/exams/" + id + "/register", { method: "POST", body: body ? JSON.stringify(body) : undefined }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  clearAll();
  state.session = { userId: 101, login: "alice" };
  state.userToken = { accessToken: "user-tok" };
  for (const m of [user.post, user.delete, ft.get, ft.asUser]) m.mockReset();
  ft.asUser.mockReturnValue(user);
});

test("registers the session's user for the exam, with the user's own token", async () => {
  user.post.mockResolvedValue({ id: 9 });
  const res = await call("32944", { user_id: 999 });
  expect(res.status).toBe(201);
  expect(await res.json()).toEqual({ registered: true });
  expect(ft.asUser).toHaveBeenCalledWith("user-tok");
  expect(user.post).toHaveBeenCalledWith("/exams/32944/exams_users", { "exams_user[user_id]": "101" });
});

test("success clears that person's cached status so the Registered mark shows", async () => {
  const load = vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("new");
  await cached("me:alice", 600_000, load);
  user.post.mockResolvedValue({ id: 9 });
  await call("32944");
  expect((await cached("me:alice", 600_000, load)).data).toBe("new");
});

test("not signed in → 401; a non-numeric id → 404; neither calls 42", async () => {
  expect((await call("../x")).status).toBe(404);
  state.session = null;
  expect((await call("32944")).status).toBe(401);
  expect(ft.asUser).not.toHaveBeenCalled();
});

test("42 refuses (full, already registered) → 409 with 42's words; exam gone → 404", async () => {
  user.post.mockRejectedValue(new FtError("refused", 422, "Exam is full"));
  const res = await call("32944");
  expect(res.status).toBe(409);
  expect((await res.json()).error.message).toContain("Exam is full");
  user.post.mockRejectedValue(new FtError("notfound", 404));
  const gone = await call("32944");
  expect(gone.status).toBe(404);
  expect((await gone.json()).error.message).toBe("That exam no longer exists.");
});

test("a refreshed personal token is saved on the response", async () => {
  state.userToken = { accessToken: "fresh", setCookie: "authjs.session-token=abc; Path=/" };
  user.post.mockResolvedValue({ id: 9 });
  expect((await call("32944")).headers.get("set-cookie")).toBe("authjs.session-token=abc; Path=/");
});
