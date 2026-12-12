import { Chess } from "chess.js";
import { PUZZLE_THEMES, checkMove, loadPuzzles, pickPuzzle, puzzleFen, puzzleRatingChange, solverSide, sprintRating, type Puzzle } from "@/lib/chess/puzzles";
import { memoryChessStore } from "./fixtures/chess-memory-store";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/chess/store", async (orig) => ({ ...(await orig<object>()), chessStore: () => db.store }));

import { GET, POST } from "@/app/api/chess/puzzles/route";

let puzzles: Puzzle[];
beforeAll(async () => {
  puzzles = await loadPuzzles();
});

test("the puzzle set covers every level, and every puzzle plays out legally", () => {
  expect(puzzles.length).toBeGreaterThan(3000);
  expect(new Set(puzzles.map((p) => p.id)).size).toBe(puzzles.length);
  expect(Math.min(...puzzles.map((p) => p.rating))).toBeLessThan(500);
  expect(Math.max(...puzzles.map((p) => p.rating))).toBeGreaterThan(2700);
  for (const p of puzzles) {
    expect(p.moves.length % 2, p.id).toBe(0); // setup move + solver moves and replies, ending on the solver
    const c = new Chess(p.fen);
    for (const m of p.moves) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  }
  for (const t of PUZZLE_THEMES) expect(puzzles.some((p) => p.themes.includes(t.id)), t.id).toBe(true);
}, 30_000); // replays every puzzle: slow on a busy machine

const mateIn1: Puzzle = { id: "t1", fen: "6k1/5ppp/8/8/8/8/R7/1r4K1 b - - 0 1", moves: ["b1b2", "a2a8"], rating: 800, themes: ["mateIn1"] };

test("the solver plays the side that didn't make the setup move", () => {
  expect(solverSide(mateIn1)).toBe("w");
  expect(puzzleFen(mateIn1, 1).split(" ")[1]).toBe("w");
});

test("moves are checked: the solution, any other mate, or wrong", () => {
  expect(checkMove(mateIn1, 1, "a2a8")).toBe("solved");
  expect(checkMove(mateIn1, 1, "a2a3")).toBe("wrong");
  expect(checkMove(mateIn1, 1, "h2h4")).toBe("wrong"); // not even legal
  const long = puzzles.find((p) => p.moves.length >= 4)!;
  expect(checkMove(long, 1, long.moves[1])).toBe("correct");
  expect(checkMove(long, long.moves.length - 1, long.moves.at(-1)!)).toBe("solved");
});

test("puzzles are picked near your rating, unseen first, and by theme", () => {
  const p = pickPuzzle(puzzles, 1500, new Set(), () => 0.5)!;
  expect(Math.abs(p.rating - 1500)).toBeLessThanOrEqual(100);
  const seen = new Set(puzzles.filter((x) => Math.abs(x.rating - 1500) <= 100).map((x) => x.id));
  const q = pickPuzzle(puzzles, 1500, seen, () => 0.5)!;
  expect(seen.has(q.id)).toBe(false);
  expect(pickPuzzle(puzzles, 1500, new Set(), () => 0.1, "fork")!.themes).toContain("fork");
  expect(pickPuzzle(puzzles, 1500, new Set(), Math.random, "noSuchTheme")).toBeNull();
});

test("rating moves more for surprises and new players", () => {
  expect(puzzleRatingChange({ rating: 1000, attempts: 0 }, 1000, true)).toBe(20);
  expect(puzzleRatingChange({ rating: 1000, attempts: 0 }, 1000, false)).toBe(-20);
  expect(puzzleRatingChange({ rating: 1000, attempts: 50 }, 1400, true)).toBeGreaterThan(puzzleRatingChange({ rating: 1000, attempts: 50 }, 1000, true));
  expect(sprintRating(0)).toBeLessThan(sprintRating(10));
});

describe("the puzzles route", () => {
  let store: ReturnType<typeof memoryChessStore>;
  const post = (body: unknown) => POST(new Request("http://localhost/api/chess/puzzles", { method: "POST", body: JSON.stringify(body) }));
  beforeEach(() => {
    session.value = { userId: 1, login: "alice" };
    db.store = store = memoryChessStore();
  });

  test("a new player starts at 1000; a solved puzzle raises the rating once", async () => {
    expect(await (await GET()).json()).toEqual({ rating: 1000, attempts: 0, solved: 0, bestSprint: 0, seen: [] });
    const p = puzzles.find((x) => x.rating === 1000) ?? puzzles[0];
    const first = await (await post({ id: p.id, solved: true })).json();
    expect(first.rated).toBe(true);
    expect(first.rating).toBe(1000 + first.change);
    expect(first).toMatchObject({ attempts: 1, solved: 1, seen: [p.id] });
    const again = await (await post({ id: p.id, solved: true })).json();
    expect(again).toMatchObject({ rated: false, change: 0, rating: first.rating, attempts: 1 });
  });

  test("sprints keep the best score; bad requests are refused", async () => {
    await post({ sprint: 12 });
    await post({ sprint: 7 });
    expect(store.puzzlers.get("alice")!.bestSprint).toBe(12);
    expect((await post({ id: "nope", solved: true })).status).toBe(400);
    expect((await post({ solved: true })).status).toBe(400);
    expect((await post({ sprint: -1 })).status).toBe(400);
  });
});
