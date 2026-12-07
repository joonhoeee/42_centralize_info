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

import { POST, DELETE } from "@/app/api/events/[id]/register/route";

const call = (fn: typeof POST, id: string, body?: unknown) =>
  fn(new Request("http://localhost/api/events/" + id + "/register", { method: "POST", body: body ? JSON.stringify(body) : undefined }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  clearAll();
  state.session = { userId: 101, login: "alice" };
  state.userToken = { accessToken: "user-tok" };
  for (const m of [user.post, user.delete, ft.get, ft.asUser]) m.mockReset();
  ft.asUser.mockReturnValue(user);
});

test("POST sends the event id and the session's user id, with the user's token", async () => {
  user.post.mockResolvedValue({ id: 9 });
  const res = await call(POST, "46174", { user_id: 999 });
  expect(res.status).toBe(201);
  expect(await res.json()).toEqual({ registered: true });
  expect(ft.asUser).toHaveBeenCalledWith("user-tok");
  expect(user.post).toHaveBeenCalledWith("/events_users", { "events_user[event_id]": "46174", "events_user[user_id]": "101" });
});

test("POST success clears that person's cached status", async () => {
  const load = vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("new");
  await cached("me:alice", 600_000, load);
  user.post.mockResolvedValue({ id: 9 });
  await call(POST, "46174");
  expect((await cached("me:alice", 600_000, load)).data).toBe("new");
});

test("POST when 42 refuses → 409 with 42's own message", async () => {
  user.post.mockRejectedValue(new FtError("refused", 422, "User has already been taken"));
  const res = await call(POST, "46174");
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { kind: "refused", message: "User has already been taken" } });
});

test("DELETE looks up the registration then deletes it", async () => {
  ft.get.mockResolvedValue([{ id: 1607598, event_id: 46174 }]);
  user.delete.mockResolvedValue(undefined);
  const res = await call(DELETE, "46174");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ registered: false });
  expect(ft.get).toHaveBeenCalledWith("/users/101/events_users", { "filter[event_id]": "46174" });
  expect(user.delete).toHaveBeenCalledWith("/events_users/1607598");
});

test("DELETE when not registered → 404 with a plain message and no delete call", async () => {
  ft.get.mockResolvedValue([]);
  const res = await call(DELETE, "46174");
  expect(res.status).toBe(404);
  expect((await res.json()).error.message).toBe("You are not registered for this event.");
  expect(user.delete).not.toHaveBeenCalled();
});

test("no personal token (refresh failed) → 401 with the session copy, no 42 call", async () => {
  state.userToken = null;
  const res = await call(POST, "46174");
  expect(res.status).toBe(401);
  expect((await res.json()).error.message).toBe("Your session has expired. Sign in again.");
  expect(ft.asUser).not.toHaveBeenCalled();
});

test("non-numeric id → 404, no 42 call", async () => {
  for (const id of ["abc", "12abc", "-1", ""]) {
    expect((await call(POST, id)).status).toBe(404);
    expect((await call(DELETE, id)).status).toBe(404);
  }
  expect(ft.asUser).not.toHaveBeenCalled();
  expect(ft.get).not.toHaveBeenCalled();
});

test("when the personal token had to be refreshed, the response saves the new session cookie", async () => {
  state.userToken = { accessToken: "fresh-tok", setCookie: "authjs.session-token=abc; Path=/; HttpOnly" };
  user.post.mockResolvedValue({ id: 9 });
  const res = await call(POST, "46174");
  expect(ft.asUser).toHaveBeenCalledWith("fresh-tok");
  expect(res.headers.get("set-cookie")).toBe("authjs.session-token=abc; Path=/; HttpOnly");
});

test("a deleted event on register → 404 with an event message, not a login message", async () => {
  user.post.mockRejectedValue(new FtError("notfound", 404));
  const res = await call(POST, "46174");
  expect(res.status).toBe(404);
  expect((await res.json()).error.message).toBe("That event no longer exists.");
});
