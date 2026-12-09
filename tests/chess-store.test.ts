import { join, move, newLobby, resign, type GameRecord, type Outcome } from "@/lib/chess/game";
import { DEFAULT_SETTINGS } from "@/lib/chess/settings";
import { commit } from "@/lib/chess/store";
import { memoryChessStore } from "./fixtures/chess-memory-store";

const T0 = 1_000_000;
const ok = (o: Outcome): GameRecord => {
  if (!o.ok) throw new Error(o.message);
  return o.game;
};

async function playing(store: ReturnType<typeof memoryChessStore>, rated = true) {
  await store.create(newLobby("g1", "alice", { ...DEFAULT_SETTINGS, side: "w", rated }, null, T0));
  const lobby = (await store.get("g1"))!;
  expect(await commit(store, lobby, ok(join(lobby, "bob", T0, () => 0)))).toBe(true);
  return (await store.get("g1"))!;
}

test("save refuses a stale version", async () => {
  const store = memoryChessStore();
  const g = await playing(store);
  const moved = ok(move(g, "alice", "e2e4", 0, T0));
  expect(await store.save(moved)).toBe(true);
  expect(await store.save(moved)).toBe(false);
  expect((await store.get("g1"))!.version).toBe(2);
});

test("a rated game's ending changes both ratings once", async () => {
  const store = memoryChessStore();
  const g = await playing(store);
  const over = ok(resign(g, "alice", T0));
  expect(await commit(store, g, over)).toBe(true);
  expect(await commit(store, g, ok(resign(g, "alice", T0)))).toBe(false);
  const rows = await store.ratings();
  expect(rows.find((r) => r.login === "alice")).toEqual({ login: "alice", rating: 1180, games: 1, wins: 0, draws: 0, losses: 1 });
  expect(rows.find((r) => r.login === "bob")).toEqual({ login: "bob", rating: 1220, games: 1, wins: 1, draws: 0, losses: 0 });
  expect((await store.get("g1"))!.ratingChange).toEqual({ w: -20, b: 20 });
});

test("casual and aborted games change no rating", async () => {
  const store = memoryChessStore();
  const g = await playing(store, false);
  expect(await commit(store, g, ok(resign(g, "alice", T0)))).toBe(true);
  const store2 = memoryChessStore();
  const g2 = await playing(store2);
  expect(await commit(store2, g2, { ...g2, status: "aborted" })).toBe(true);
  expect(await store.ratings()).toEqual([]);
  expect(await store2.ratings()).toEqual([]);
  expect((await store.get("g1"))!.ratingChange).toBeNull();
});

test("commit with nothing changed writes nothing", async () => {
  const store = memoryChessStore();
  const g = await playing(store);
  expect(await commit(store, g, g)).toBe(true);
  expect((await store.get("g1"))!.version).toBe(g.version);
});
