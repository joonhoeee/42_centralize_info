import data from "@/lib/xiangqi/data/puzzles.json";
import type { Puzzle } from "@/lib/chess/puzzles";
import { XQ_PUZZLE_THEMES, xqCheckMove, xqPuzzleFen, xqSolverSide } from "@/lib/xiangqi/puzzles";
import { Game } from "@/lib/xiangqi/rules";

const puzzles = data as Puzzle[];
const sample: Puzzle = { id: "t1", fen: "4k4/9/4P4/9/9/9/9/9/R8/5K3 w - - 0 1", moves: ["a2a1", "e10d10", "a1a10"], rating: 800, themes: ["mateIn1"] };

test("checking a solver's move", () => {
  // Red plays a2a1 as the "opponent" setup here; Black is the solver.
  const p: Puzzle = { id: "t2", fen: "4k4/9/4P4/9/9/9/9/9/9/R4K3 b - - 0 1", moves: ["e10d10", "a1a10"], rating: 800, themes: [] };
  expect(xqSolverSide(p)).toBe("w");
  expect(xqCheckMove(p, 1, "a1a10")).toBe("solved");
  expect(xqCheckMove(p, 1, "a1a9")).toBe("wrong");
  expect(xqCheckMove(p, 1, "zz")).toBe("wrong");
  expect(xqPuzzleFen(p, 1)).toBe(new Game(p.fen, ["e10d10"]).fen());
  void sample;
});

test("the generated puzzles are legal, solvable and well formed", () => {
  const ids = new Set<string>();
  const known = new Set(XQ_PUZZLE_THEMES.map((t) => t.id).concat("mate"));
  for (const p of puzzles) {
    expect(ids.has(p.id), p.id).toBe(false);
    ids.add(p.id);
    expect(p.moves.length % 2, p.id).toBe(0); // setup move + the solver's moves and replies, ending on the solver
    const g = new Game(p.fen, p.moves); // throws on an illegal move
    for (const t of p.themes) expect(known.has(t), `${p.id} ${t}`).toBe(true);
    const mate = p.themes.find((t) => /^mateIn\d$/.test(t));
    if (mate) {
      expect(g.end(), p.id).toMatchObject({ winner: xqSolverSide(p) });
      expect(p.moves.length, p.id).toBe(Number(mate.slice(-1)) * 2);
    }
    expect(p.rating, p.id).toBeGreaterThan(300);
  }
});
