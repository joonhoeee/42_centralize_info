import { DEFAULT_SETTINGS } from "@/lib/chess/settings";
import { memoryChessStore } from "./fixtures/chess-memory-store";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ chess: null as unknown, xiangqi: null as unknown }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/chess/store", async (orig) => ({ ...(await orig<object>()), chessStore: () => db.chess, xiangqiStore: () => db.xiangqi }));

import * as lobbies from "@/app/api/xiangqi/lobbies/route";
import * as joinRoute from "@/app/api/xiangqi/join/route";
import * as games from "@/app/api/xiangqi/games/[id]/route";
import * as history from "@/app/api/xiangqi/history/route";
import * as chessLobbies from "@/app/api/chess/lobbies/route";

const T0 = Date.UTC(2026, 11, 12, 4);
const as = (login: string) => (session.value = { userId: 1, login });
const post = (url: string, body: unknown) => new Request(`http://localhost${url}`, { method: "POST", body: JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.useFakeTimers({ now: T0, toFake: ["Date"] });
  db.chess = memoryChessStore();
  db.xiangqi = memoryChessStore();
  as("alice");
});
afterEach(() => vi.useRealTimers());

async function start() {
  const made = await lobbies.POST(post("/api/xiangqi/lobbies", { ...DEFAULT_SETTINGS, side: "w", time: "none" }));
  expect(made.status).toBe(201);
  const { id } = await made.json();
  as("bob");
  expect((await joinRoute.POST(post("/api/xiangqi/join", { id }))).status).toBe(200);
  return id as string;
}

test("a live game checks moves with the xiangqi rules and is kept apart from chess", async () => {
  const id = await start();
  as("alice");
  const chessMove = await games.POST(post(`/api/xiangqi/games/${id}`, { action: "move", uci: "e2e4", ply: 0 }), ctx(id));
  expect(chessMove.status).toBe(400);
  const ok = await games.POST(post(`/api/xiangqi/games/${id}`, { action: "move", uci: "h3e3", ply: 0 }), ctx(id));
  expect(ok.status).toBe(200);
  expect((await ok.json()).moves).toEqual(["h3e3"]);
  as("bob");
  const reply = await games.POST(post(`/api/xiangqi/games/${id}`, { action: "move", uci: "h10g8", ply: 1 }), ctx(id));
  expect(reply.status).toBe(200);
  // Chess knows nothing about it.
  as("alice");
  expect((await (await chessLobbies.GET()).json()).mine).toBeNull();
  expect((await (await lobbies.GET()).json()).mine).toEqual({ id, status: "playing" });
});

test("a resignation ends the game, and it shows in both players' history", async () => {
  const id = await start();
  as("alice");
  expect((await games.POST(post(`/api/xiangqi/games/${id}`, { action: "move", uci: "h3e3", ply: 0 }), ctx(id))).status).toBe(200);
  as("bob");
  const res = await games.POST(post(`/api/xiangqi/games/${id}`, { action: "resign" }), ctx(id));
  expect((await res.json()).result).toMatchObject({ winner: "w", reason: "resign" });
  for (const [login, outcome] of [["alice", "win"], ["bob", "loss"]]) {
    as(login);
    const list = await (await history.GET()).json();
    expect(list.games).toHaveLength(1);
    expect(list.games[0]).toMatchObject({ kind: "live", outcome, moves: ["h3e3"] });
  }
});

test("a finished game against the computer is kept; an unfinished or chess one is refused", async () => {
  const game = { id: "game-0001", level: "easy", side: "w", moves: ["h3e3"], resigned: true };
  expect((await history.POST(post("/api/xiangqi/history", game))).status).toBe(201);
  expect((await history.POST(post("/api/xiangqi/history", { ...game, id: "game-0002", resigned: false }))).status).toBe(400);
  expect((await history.POST(post("/api/xiangqi/history", { ...game, id: "game-0003", moves: ["e2e4"] }))).status).toBe(400);
  const list = await (await history.GET()).json();
  expect(list.games.map((g: { id: string }) => g.id)).toEqual(["game-0001"]);
});
