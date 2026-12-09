import { memoryChessStore } from "./fixtures/chess-memory-store";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/chess/store", async (orig) => ({ ...(await orig<object>()), chessStore: () => db.store }));

import { GET, POST } from "@/app/api/chess/lobbies/route";
import { POST as JOIN } from "@/app/api/chess/join/route";

const T0 = Date.UTC(2026, 11, 9, 4);
let store: ReturnType<typeof memoryChessStore>;
const as = (login: string) => (session.value = { userId: 1, login });
const list = async () => (await GET()).json();
const create = (body: unknown) => POST(new Request("http://localhost/api/chess/lobbies", { method: "POST", body: JSON.stringify(body) }));
const join = (body: unknown) => JOIN(new Request("http://localhost/api/chess/join", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.useFakeTimers({ now: T0, toFake: ["Date"] });
  as("alice");
  db.store = store = memoryChessStore();
});
afterEach(() => vi.useRealTimers());

test("creating a lobby lists it for others but not as joinable by its creator", async () => {
  const res = await create({ time: "3+2", side: "b" });
  expect(res.status).toBe(201);
  const made = await res.json();
  expect(made).toMatchObject({ status: "waiting", settings: { time: "3+2", side: "b", rated: true }, creator: { login: "alice", rating: 1200 } });
  expect(await list()).toEqual({ lobbies: [], mine: { id: made.id, status: "waiting" } });
  as("bob");
  expect(await list()).toEqual({
    lobbies: [{ id: made.id, creator: "alice", rating: 1200, provisional: true, time: "3+2", rated: true, joinerSide: "white" }],
    mine: null,
  });
});

test("private lobbies are joined by code and never listed", async () => {
  const made = await (await create({ visibility: "private" })).json();
  expect(made.code).toMatch(/^[A-Z2-9]{6}$/);
  as("bob");
  expect((await list()).lobbies).toEqual([]);
  const res = await join({ code: made.code.toLowerCase() });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ id: made.id, status: "playing", code: null });
});

test("a lobby whose creator left 90 s ago drops off the list", async () => {
  await create({});
  as("bob");
  vi.setSystemTime(T0 + 90_001);
  expect((await list()).lobbies).toEqual([]);
  as("alice");
  expect((await list()).mine).toBeNull();
});

test("joining starts the game for both", async () => {
  const made = await (await create({ side: "w" })).json();
  as("bob");
  const joined = await (await join({ id: made.id })).json();
  expect(joined).toMatchObject({ status: "playing", you: "b", white: { login: "alice" }, black: { login: "bob" } });
  as("alice");
  expect((await list()).mine).toEqual({ id: made.id, status: "playing" });
});

test("you can't join your own lobby", async () => {
  const made = await (await create({})).json();
  const res = await join({ id: made.id });
  expect(res.status).toBe(400);
  expect((await res.json()).error.message).toBe("You can't join your own lobby.");
});

test("a filled lobby can't be joined", async () => {
  const made = await (await create({})).json();
  as("bob");
  await join({ id: made.id });
  as("carol");
  const res = await join({ id: made.id });
  expect(res.status).toBe(409);
  expect((await res.json()).error.message).toBe("Someone else already joined that lobby.");
});

test("a bad code or id is a 404", async () => {
  for (const body of [{ code: "ZZZZZZ" }, { id: "nope" }, {}]) {
    const res = await join(body);
    expect(res.status).toBe(404);
    expect((await res.json()).error.message).toBe("That lobby doesn't exist or has closed.");
  }
});

test("only one lobby or game at a time", async () => {
  await create({});
  const res = await create({});
  expect(res.status).toBe(409);
  expect((await res.json()).error.message).toBe("You already have a game or lobby open. Finish or cancel it first.");
  as("bob");
  await create({});
  const other = (await store.open()).find((g) => g.creator === "alice")!;
  expect((await join({ id: other.id })).status).toBe(409);
});

test("bad settings are refused", async () => {
  const res = await create({ time: "2+1" });
  expect(res.status).toBe(400);
  expect((await res.json()).error.message).toBe("Those lobby settings aren't possible.");
});

test("no session → 401; no database → 503", async () => {
  session.value = null;
  expect((await GET()).status).toBe(401);
  as("alice");
  db.store = null;
  const res = await create({});
  expect(res.status).toBe(503);
  expect((await res.json()).error.message).toBe("Chess is unavailable right now.");
});

test("opening the join link again after joining returns your game", async () => {
  const made = await (await create({ visibility: "private" })).json();
  as("bob");
  await join({ code: made.code });
  const again = await join({ code: made.code });
  expect(again.status).toBe(200);
  expect(await again.json()).toMatchObject({ id: made.id, status: "playing", you: expect.any(String) });
});

test("two join requests from the same person at once both land in the game", async () => {
  const made = await (await create({})).json();
  as("bob");
  const [a, b] = await Promise.all([join({ id: made.id }), join({ id: made.id })]);
  expect([a.status, b.status]).toEqual([200, 200]);
});

test("the creator's check-in landing mid-join does not turn the joiner away", async () => {
  const made = await (await create({})).json();
  const realGet = store.get;
  let interfered = false;
  store.get = async (id) => {
    const g = await realGet(id);
    if (!interfered && g) {
      interfered = true;
      await store.save({ ...g, seen: { ...g.seen, alice: Date.now() } });
    }
    return g;
  };
  as("bob");
  expect((await join({ id: made.id })).status).toBe(200);
});
