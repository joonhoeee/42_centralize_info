import { newLobby, type GameRecord } from "@/lib/chess/game";
import { computerEntry, computerResult, historyOf, liveEntry, parseComputerGame, recordOf } from "@/lib/chess/history";
import { memoryChessStore } from "./fixtures/chess-memory-store";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/chess/store", async (orig) => ({ ...(await orig<object>()), chessStore: () => db.store }));

import { GET, POST } from "@/app/api/chess/history/route";

const FOOLS = ["f2f3", "e7e5", "g2g4", "d8h4"];
const ID = "0b6f3c1e-7a5d-4d7e-9b1a-2c3d4e5f6a7b";

function liveGame(id: string, white: string, black: string, winner: "w" | "b" | null, at: number, extra: Partial<GameRecord> = {}): GameRecord {
  const g = newLobby(id, white, { time: "3+2", side: "w", rated: true, visibility: "public", takebacks: false } as GameRecord["settings"], null, at - 1000);
  return { ...g, status: "over", white, black, moves: ["e2e4", "e7e5"], result: { winner, reason: winner ? "resign" : "agreement", at }, ratingChange: { w: 8, b: -8 }, ...extra };
}

test("a computer game's result comes from its moves, or a resignation", () => {
  expect(computerResult(FOOLS, "b", false)).toEqual({ winner: "b", reason: "checkmate" });
  expect(computerResult(["e2e4"], "w", true)).toEqual({ winner: "b", reason: "resign" });
  expect(computerResult(["e2e4"], "w", false)).toBeNull();
});

test("only finished, legal computer games are accepted", () => {
  expect(parseComputerGame({ id: ID, level: "easy", side: "b", moves: FOOLS })).toEqual({ id: ID, level: "easy", side: "b", moves: FOOLS, resigned: false });
  expect(parseComputerGame({ id: ID, level: "easy", side: "w", moves: ["e2e4"], resigned: true })).not.toBeNull();
  expect(parseComputerGame({ id: ID, level: "easy", side: "w", moves: ["e2e4"] })).toBeNull(); // not over
  expect(parseComputerGame({ id: ID, level: "easy", side: "w", moves: ["e2e5"], resigned: true })).toBeNull(); // illegal
  expect(parseComputerGame({ id: ID, level: "godlike", side: "w", moves: FOOLS })).toBeNull();
  expect(parseComputerGame({ id: "x", level: "easy", side: "w", moves: FOOLS })).toBeNull();
  expect(parseComputerGame({ id: ID, level: "easy", side: "w", moves: [], resigned: true })).toBeNull();
  expect(parseComputerGame(null)).toBeNull();
});

test("live games are seen from the player's side; others' and unfinished games are left out", () => {
  const g = liveGame("g1", "alice", "bob", "b", 5000);
  expect(liveEntry(g, "alice")).toMatchObject({ kind: "live", you: "w", outcome: "loss", reason: "resign", time: "3+2", rated: true, ratingChange: 8 });
  expect(liveEntry(g, "bob")).toMatchObject({ you: "b", outcome: "win", ratingChange: -8 });
  expect(liveEntry(g, "carol")).toBeNull();
  expect(liveEntry({ ...g, status: "aborted" }, "alice")).toBeNull();
});

test("both kinds merge newest first, with a win/draw/loss count", () => {
  const comp = { id: ID, login: "alice", level: "beginner" as const, side: "b" as const, moves: FOOLS, resigned: false, endedAt: 9000 };
  expect(computerEntry(comp)).toMatchObject({ white: "Computer (Beginner)", black: "alice", outcome: "win", reason: "checkmate" });
  const list = historyOf("alice", [liveGame("g1", "alice", "bob", null, 5000), liveGame("g2", "bob", "alice", "w", 7000)], [comp]);
  expect(list.map((g) => g.id)).toEqual([ID, "g2", "g1"]);
  expect(recordOf(list)).toEqual({ win: 1, draw: 1, loss: 1 });
});

describe("the history route", () => {
  let store: ReturnType<typeof memoryChessStore>;
  const post = (body: unknown) => POST(new Request("http://localhost/api/chess/history", { method: "POST", body: JSON.stringify(body) }));
  beforeEach(() => {
    session.value = { userId: 1, login: "alice" };
    db.store = store = memoryChessStore();
  });

  test("keeps a finished computer game once, and lists it with live games", async () => {
    expect((await post({ id: ID, level: "easy", side: "b", moves: FOOLS })).status).toBe(201);
    expect((await post({ id: ID, level: "easy", side: "b", moves: FOOLS })).status).toBe(201);
    expect(store.computer.size).toBe(1);
    store.games.set("g1", { ...liveGame("g1", "alice", "bob", "w", 1000), version: 1 });
    const { games } = await (await GET()).json();
    expect(games.map((g: { id: string }) => g.id)).toEqual([ID, "g1"]);
    expect(games[0]).toMatchObject({ kind: "computer", outcome: "win", level: "easy" });
  });

  test("refuses games that aren't over, and other people's games stay private", async () => {
    expect((await post({ id: ID, level: "easy", side: "w", moves: ["e2e4"] })).status).toBe(400);
    await post({ id: ID, level: "easy", side: "b", moves: FOOLS });
    session.value = { userId: 2, login: "bob" };
    expect((await (await GET()).json()).games).toEqual([]);
  });

  test("signed-out requests are turned away", async () => {
    session.value = null;
    expect((await GET()).status).toBe(401);
  });
});
