import { join, move, newLobby, type GameRecord, type Outcome } from "@/lib/chess/game";
import { DEFAULT_SETTINGS } from "@/lib/chess/settings";
import { memoryChessStore } from "./fixtures/chess-memory-store";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("@/lib/ft/sources", () => ({ loadPhotos: async () => new Map([["bob", "/p/bob"]]) }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/chess/store", async (orig) => ({ ...(await orig<object>()), chessStore: () => db.store }));
vi.mock("@/lib/games/store", () => ({ scoreStore: () => null }));

import { GET } from "@/app/api/leaderboard/route";

const T0 = Date.UTC(2026, 11, 9, 4);
let store: ReturnType<typeof memoryChessStore>;
const board = async () => (await GET(new Request("http://localhost/api/leaderboard?game=chess"))).json();
const row = (login: string, rating: number, games: number, wins: number, draws: number, losses: number) => ({ login, rating, games, wins, draws, losses });
const ok = (o: Outcome): GameRecord => {
  if (!o.ok) throw new Error(o.message);
  return o.game;
};

beforeEach(() => {
  vi.useFakeTimers({ now: T0, toFake: ["Date"] });
  session.value = { userId: 101, login: "alice" };
  db.store = store = memoryChessStore();
});
afterEach(() => vi.useRealTimers());

test("chess board: established first, provisional after, with W–D–L", async () => {
  for (const r of [row("new", 1400, 3, 3, 0, 0), row("alice", 1216, 14, 8, 2, 4), row("bob", 1300, 20, 12, 0, 8), row("carol", 1216, 10, 5, 0, 5)]) {
    store.rows.set(r.login, r);
  }
  expect(await board()).toEqual({
    game: "chess",
    puzzle: null,
    today: null,
    title: "Ratings",
    entries: [
      { rank: 1, login: "bob", photo: "/p/bob", label: "1300 · 20 games · 12–0–8", hard: false, mine: false },
      { rank: 2, login: "alice", photo: null, label: "1216 · 14 games · 8–2–4", hard: false, mine: true },
      { rank: 2, login: "carol", photo: null, label: "1216 · 10 games · 5–0–5", hard: false, mine: false },
      { rank: 4, login: "new", photo: null, label: "1400? · 3 games · 3–0–0", hard: false, mine: false },
    ],
  });
});

test("chess board settles games that ran out of time", async () => {
  const lobby = newLobby("g1", "alice", { ...DEFAULT_SETTINGS, side: "w" }, null, T0);
  await store.create(lobby);
  let g = ok(join(lobby, "bob", T0, () => 0));
  g = ok(move(g, "alice", "e2e4", 0, T0));
  g = ok(move(g, "bob", "e7e5", 1, T0));
  await store.save(g);
  vi.setSystemTime(T0 + 3_600_000);
  const out = await board();
  expect(out.entries.map((e: { login: string; label: string }) => [e.login, e.label])).toEqual([
    ["bob", "1220? · 1 game · 1–0–0"],
    ["alice", "1180? · 1 game · 0–0–1"],
  ]);
  expect((await store.get("g1"))!.status).toBe("over");
});

test("no database → 503", async () => {
  db.store = null;
  expect((await GET(new Request("http://localhost/api/leaderboard?game=chess"))).status).toBe(503);
});
