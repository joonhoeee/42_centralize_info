import { join, newLobby } from "@/lib/chess/game";
import { DEFAULT_SETTINGS, type LobbySettings } from "@/lib/chess/settings";
import { memoryChessStore } from "./fixtures/chess-memory-store";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/chess/store", async (orig) => ({ ...(await orig<object>()), chessStore: () => db.store }));

import { GET, POST } from "@/app/api/chess/games/[id]/route";

const T0 = Date.UTC(2026, 11, 9, 4);
let store: ReturnType<typeof memoryChessStore>;
const as = (login: string) => (session.value = { userId: 1, login });
const ctx = { params: Promise.resolve({ id: "g1" }) };
const read = () => GET(new Request("http://localhost/api/chess/games/g1"), ctx);
const act = (body: unknown) => POST(new Request("http://localhost/api/chess/games/g1", { method: "POST", body: JSON.stringify(body) }), ctx);
const mv = (login: string, uci: string, ply: number) => (as(login), act({ action: "move", uci, ply }));

async function startGame(settings: Partial<LobbySettings> = {}) {
  const lobby = newLobby("g1", "alice", { ...DEFAULT_SETTINGS, side: "w", ...settings }, null, T0);
  await store.create(lobby);
  const g = join(lobby, "bob", T0, () => 0);
  if (!g.ok) throw new Error(g.message);
  await store.save(g.game);
}

beforeEach(() => {
  vi.useFakeTimers({ now: T0, toFake: ["Date"] });
  as("alice");
  db.store = store = memoryChessStore();
});
afterEach(() => vi.useRealTimers());

test("a full game through the route: moves, checkmate, ratings shown on the result", async () => {
  await startGame();
  for (const [i, [who, uci]] of [["alice", "f2f3"], ["bob", "e7e5"], ["alice", "g2g4"], ["bob", "d8h4"]].entries()) {
    expect((await mv(who, uci, i)).status).toBe(200);
  }
  as("alice");
  const view = await (await read()).json();
  expect(view).toMatchObject({ status: "over", you: "w", result: { winner: "b", reason: "checkmate" }, ratingChange: { w: -20, b: 20 } });
  expect((await store.ratings()).map((r) => [r.login, r.rating])).toEqual(
    expect.arrayContaining([
      ["alice", 1180],
      ["bob", 1220],
    ]),
  );
});

test("two moves sent at once: one wins, the other gets 409", async () => {
  await startGame();
  const [a, b] = await Promise.all([act({ action: "move", uci: "e2e4", ply: 0 }), act({ action: "move", uci: "d2d4", ply: 0 })]);
  expect([a.status, b.status].sort()).toEqual([200, 409]);
  expect((await store.get("g1"))!.moves).toHaveLength(1);
});

test("illegal and out-of-turn moves are refused with a message", async () => {
  await startGame();
  const res = await mv("bob", "e7e5", 0);
  expect(res.status).toBe(400);
  expect((await res.json()).error).toEqual({ kind: "refused", message: "It's not your turn." });
});

test("resign, draw offer and accept, takeback", async () => {
  await startGame({ takebacks: true });
  await mv("alice", "e2e4", 0);
  expect(await (await act({ action: "offer", kind: "takeback" })).json()).toMatchObject({ offer: { kind: "takeback", by: "w" } });
  as("bob");
  expect(await (await act({ action: "answer", accept: true })).json()).toMatchObject({ moves: [], offer: null });
  await act({ action: "offer", kind: "draw" });
  as("alice");
  expect(await (await act({ action: "answer", accept: true })).json()).toMatchObject({ status: "over", result: { reason: "agreement", winner: null } });

  db.store = store = memoryChessStore();
  await startGame();
  expect(await (await act({ action: "resign" })).json()).toMatchObject({ status: "over", result: { reason: "resign", winner: "b" } });
});

test("claim is refused until the opponent has been gone 90 s", async () => {
  await startGame({ time: "none" });
  await mv("alice", "e2e4", 0);
  await mv("bob", "e7e5", 1);
  await mv("alice", "g1f3", 2);
  as("alice");
  vi.setSystemTime(T0 + 90_000);
  expect((await act({ action: "claim" })).status).toBe(400);
  vi.setSystemTime(T0 + 90_001);
  expect(await (await read()).json()).toMatchObject({ canClaim: true });
  expect(await (await act({ action: "claim" })).json()).toMatchObject({ status: "over", result: { winner: "w", reason: "abandoned" } });
});

test("a stranger cannot read a game in progress, but can see a waiting lobby", async () => {
  await store.create(newLobby("g1", "alice", DEFAULT_SETTINGS, null, T0));
  as("carol");
  expect((await read()).status).toBe(200);
  expect((await store.get("g1"))!.seen.carol).toBeUndefined();
  db.store = store = memoryChessStore();
  await startGame();
  as("carol");
  const res = await read();
  expect(res.status).toBe(404);
  expect((await res.json()).error.message).toBe("That game doesn't exist.");
});

test("GET settles a flagged game and applies the rating", async () => {
  await startGame();
  await mv("alice", "e2e4", 0);
  await mv("bob", "e7e5", 1);
  vi.setSystemTime(T0 + 3_600_000);
  as("bob");
  expect(await (await read()).json()).toMatchObject({ status: "over", result: { winner: "b", reason: "timeout", at: T0 + 300_000 }, ratingChange: { w: -20, b: 20 } });
});

test("the creator can cancel a waiting lobby", async () => {
  await store.create(newLobby("g1", "alice", DEFAULT_SETTINGS, null, T0));
  expect(await (await act({ action: "cancel" })).json()).toMatchObject({ status: "cancelled" });
});

test("an unknown action is refused", async () => {
  await startGame();
  expect((await act({ action: "fly" })).status).toBe(400);
});

test("a check-in landing between reading and writing a move does not refuse the move", async () => {
  await startGame();
  const realGet = store.get;
  let interfered = false;
  store.get = async (id) => {
    const g = await realGet(id);
    if (!interfered && g) {
      interfered = true; // bob's page checks in while alice's move is in flight
      await store.save({ ...g, seen: { ...g.seen, bob: T0 } });
    }
    return g;
  };
  const res = await act({ action: "move", uci: "e2e4", ply: 0 });
  expect(res.status).toBe(200);
  expect((await store.get("g1"))!.moves).toEqual(["e2e4"]);
});

test("every view carries the stored version, so pages can drop older answers", async () => {
  await startGame();
  const before = await (await read()).json();
  const after = await (await act({ action: "move", uci: "e2e4", ply: 0 })).json();
  expect(after.version).toBeGreaterThan(before.version);
});
