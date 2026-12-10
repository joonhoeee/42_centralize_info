import { FtError } from "@/lib/ft/client";
import { clearAll } from "@/lib/ft/cache";
import full from "./fixtures/user-full.json";
import locations from "./fixtures/locations.json";
import events from "./fixtures/events.json";
import exams from "./fixtures/exams.json";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const ft = vi.hoisted(() => ({ get: vi.fn(), getAll: vi.fn(), asUser: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value, getUserAccessToken: async () => null }));
vi.mock("@/lib/ft", () => ({ ft }));

import { GET as getLocations } from "@/app/api/locations/route";
import { GET as getUpcoming } from "@/app/api/upcoming/route";
import { GET as getMe } from "@/app/api/me/route";
import { GET as getUser } from "@/app/api/users/[login]/route";

const req = new Request("http://localhost/api/x");
const user = (login: string) => getUser(req, { params: Promise.resolve({ login }) });

beforeEach(() => {
  clearAll();
  session.value = { userId: 101, login: "alice" };
  ft.get.mockReset();
  ft.getAll.mockReset();
});

test("no session → 401 with the session copy", async () => {
  session.value = null;
  for (const res of [await getLocations(), await getUpcoming(), await getMe(), await user("alice")]) {
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { kind: "session", message: "Your session has expired. Sign in again." } });
  }
  expect(ft.get).not.toHaveBeenCalled();
  expect(ft.getAll).not.toHaveBeenCalled();
});

test("locations returns an Envelope of Occupant[] and hits 42 once for two calls inside 30 s", async () => {
  ft.getAll.mockResolvedValue(locations);
  const body = await (await getLocations()).json();
  await getLocations();
  expect(ft.getAll).toHaveBeenCalledTimes(1);
  expect(ft.getAll).toHaveBeenCalledWith("/campus/34/locations", { "filter[active]": "true" });
  expect(body.stale).toBe(false);
  expect(body.data).toHaveLength(3);
  expect(body.data[0]).toEqual({ host: "u82z05s02", login: "alice", photo: `/api/photo?src=${encodeURIComponent("https://cdn.example/small_alice.jpg")}`, since: "2026-12-07T01:00:00.000Z" });
});

test("users/[login]: 'ALICE ' is cleaned to 'alice' before calling 42", async () => {
  ft.get.mockResolvedValue(full);
  const res = await user("ALICE ");
  expect(res.status).toBe(200);
  expect(ft.get).toHaveBeenCalledWith("/users/alice");
  expect((await res.json()).data.login).toBe("alice");
});

test("users/[login]: 42 404 → 404 with the unknown-login copy", async () => {
  ft.get.mockRejectedValue(new FtError("notfound", 404));
  const res = await user("zzz");
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: { kind: "notfound", message: "No student with the login 'zzz'" } });
});

test("users/[login]: '../x' → 404 without calling 42", async () => {
  const res = await user("../x");
  expect(res.status).toBe(404);
  expect((await res.json()).error.message).toBe("No student with the login '../x'");
  expect(ft.get).not.toHaveBeenCalled();
});

test("secret error → 500 with the exact secret copy", async () => {
  ft.getAll.mockRejectedValue(new FtError("secret", 401));
  const res = await getLocations();
  expect(res.status).toBe(500);
  expect((await res.json()).error).toEqual({ kind: "secret", message: "The 42 app secret has expired or is wrong. Update FT_SECRET in .env and restart." });
});

test("42 down with cached data → 200 with stale: true", async () => {
  vi.useFakeTimers();
  try {
    ft.getAll.mockResolvedValueOnce(locations).mockRejectedValueOnce(new FtError("network", 0));
    await getLocations();
    vi.advanceTimersByTime(31_000);
    const res = await getLocations();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stale).toBe(true);
    expect(body.data).toHaveLength(3);
  } finally {
    vi.useRealTimers();
  }
});

test("42 down with nothing cached → 502 with the unreachable copy", async () => {
  ft.getAll.mockRejectedValue(new FtError("network", 0));
  const res = await getLocations();
  expect(res.status).toBe(502);
  expect((await res.json()).error.message).toBe("Can't reach 42 right now.");
});

test("upcoming merges events and exams", async () => {
  ft.get.mockImplementation(async (path: string) => (path.endsWith("/events") ? events : exams));
  const body = await (await getUpcoming()).json();
  expect(body.data.map((i: { kind: string }) => i.kind)).toEqual(["exam", "event"]);
  expect(ft.get).toHaveBeenCalledWith("/campus/34/events", { "filter[future]": "true" });
  expect(ft.get).toHaveBeenCalledWith("/campus/34/exams", { "filter[future]": "true" });
});

test("me: marks the events the person is registered for", async () => {
  ft.get.mockImplementation(async (path: string) => {
    if (path === "/campus/34/events") return events;
    if (path === "/campus/34/exams") return exams;
    if (path === "/users/alice") return full;
    if (path === "/users/101/events_users") return [{ id: 1, event_id: 46174 }];
    if (path === "/users/101/exams") return [{ id: 32944 }];
    throw new Error("unexpected " + path);
  });
  const body = await (await getMe()).json();
  expect(body.data).toMatchObject({ login: "alice", registeredEventIds: [46174], registeredExamIds: [32944] });
  expect(ft.get).toHaveBeenCalledWith("/users/101/events_users", { "filter[event_id]": "46174" });
  expect(ft.get).toHaveBeenCalledWith("/users/101/exams", { "filter[future]": "true" });
});

test("me: with no upcoming events, events_users is not requested", async () => {
  ft.get.mockImplementation(async (path: string) => {
    if (path === "/campus/34/events") return [];
    if (path === "/campus/34/exams") return [];
    if (path === "/users/alice") return full;
    if (path === "/users/101/exams") return [];
    throw new Error("unexpected " + path);
  });
  const body = await (await getMe()).json();
  expect(body.data.registeredEventIds).toEqual([]);
  expect(ft.get.mock.calls.map((c) => c[0])).not.toContain("/users/101/events_users");
});

test("me: the radar gets every skill of the cursus; the skill list is asked of 42 once", async () => {
  ft.get.mockImplementation(async (path: string) => {
    if (path === "/campus/34/events" || path === "/campus/34/exams" || path === "/users/101/exams") return [];
    if (path === "/users/alice") return full;
    throw new Error("unexpected " + path);
  });
  ft.getAll.mockResolvedValue([{ name: "Rigor" }, { name: "Web" }, { name: "Security" }]);
  const body = await (await getMe()).json();
  expect(ft.getAll).toHaveBeenCalledWith("/cursus/21/skills");
  expect(body.data.skills.map((s: { name: string }) => s.name)).toEqual(["Algorithms & AI", "Rigor", "Security", "Unix", "Web"]);
  await user("alice");
  expect(ft.getAll).toHaveBeenCalledTimes(1);
});

test("me: if the cursus skill list cannot be loaded, the card still shows the person's own skills", async () => {
  ft.get.mockImplementation(async (path: string) => {
    if (path === "/campus/34/events" || path === "/campus/34/exams" || path === "/users/101/exams") return [];
    if (path === "/users/alice") return full;
    throw new Error("unexpected " + path);
  });
  ft.getAll.mockRejectedValue(new FtError("upstream", 500));
  const res = await getMe();
  expect(res.status).toBe(200);
  expect((await res.json()).data.skills).toHaveLength(3);
});
