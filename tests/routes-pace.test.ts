import type { PaceSetting } from "@/lib/pace";
import type { PaceStore } from "@/lib/pace-store";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/pace-store", () => ({ paceStore: () => db.store }));

import { GET, PUT } from "@/app/api/pace/route";

function memoryStore(): PaceStore & { rows: Map<string, PaceSetting> } {
  const rows = new Map<string, PaceSetting>();
  return { rows, get: async (login) => rows.get(login) ?? null, set: async (login, s) => void rows.set(login, s) };
}
const get = (query = "") => GET(new Request("http://x/api/pace" + query));
const put = (body: unknown) => PUT(new Request("http://x/api/pace", { method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => {
  session.value = { userId: 101, login: "alice" };
  db.store = memoryStore();
});

test("a student saves and reads back their own pace", async () => {
  expect(await (await get()).json()).toBeNull();
  const res = await put({ pace: 22, milestone: null });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ pace: 22, milestone: null });
  expect(await (await get()).json()).toEqual({ pace: 22, milestone: null });
  await put({ pace: 18, milestone: 3 });
  expect(await (await get()).json()).toEqual({ pace: 18, milestone: 3 });
});

test("another student's pace can be read but never written", async () => {
  const store = db.store as ReturnType<typeof memoryStore>;
  store.rows.set("bob", { pace: 12, milestone: null });
  expect(await (await get("?login=bob")).json()).toEqual({ pace: 12, milestone: null });
  await put({ pace: 24, milestone: null, login: "bob" });
  expect(store.rows.get("bob")).toEqual({ pace: 12, milestone: null });
  expect(store.rows.get("alice")).toEqual({ pace: 24, milestone: null });
  expect(await (await get("?login=../x")).json()).toBeNull();
});

test("bad values are refused and nothing is saved", async () => {
  for (const body of [{ pace: 7 }, { pace: "22" }, { pace: 23 }, { pace: 22, milestone: 7 }, { pace: 22, milestone: -1 }, { pace: 22, milestone: 1.5 }, { pace: 22, milestone: "2" }, {}, "not json"]) {
    expect((await put(body)).status).toBe(400);
  }
  expect((db.store as ReturnType<typeof memoryStore>).rows.size).toBe(0);
});

test("without a database, or with one that fails, reading gives null and saving says so", async () => {
  db.store = null;
  expect(await (await get()).json()).toBeNull();
  expect((await put({ pace: 22 })).status).toBe(503);
  db.store = { get: async () => Promise.reject(new Error("down")), set: async () => Promise.reject(new Error("down")) };
  expect((await get()).status).toBe(200);
  expect(await (await get()).json()).toBeNull();
  expect((await put({ pace: 22 })).status).toBe(503);
});

test("signed out, nothing is read or saved", async () => {
  session.value = null;
  expect((await get()).status).toBe(401);
  expect((await put({ pace: 22 })).status).toBe(401);
});
