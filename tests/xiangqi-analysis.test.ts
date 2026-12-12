import { MATE } from "@/lib/chess/analysis";
import { isXqSacrifice, reviewXqGame, xqLine, xqMateName, xqOpenings, xqFinalEval } from "@/lib/xiangqi/analysis";
import { Game, applyMove, legalMoves, moveUci, parseFen } from "@/lib/xiangqi/rules";

const play = (fen: string, uci: string) => {
  const p = parseFen(fen);
  const m = legalMoves(p).find((x) => moveUci(x) === uci)!;
  return { move: m, after: applyMove(p, m) };
};

test("openings are named from the first moves", () => {
  expect(xqOpenings(["C2.5", "C8.5"])).toEqual(["Central Cannon (中炮)", "Central Cannon vs Same Direction Cannons (順炮)"]);
  expect(xqOpenings(["C2.5", "C2.5"])[1]).toBe("Central Cannon vs Opposite Direction Cannons (列炮)");
  expect(xqOpenings(["C2.5", "H8+7", "H2+3", "H2+3"])).toEqual(["Central Cannon (中炮)", null, null, "Central Cannon vs Screen Horses (屏風馬)"]);
  expect(xqOpenings(["P7+1", "P7+1"])).toEqual(["Pawn Opening (仙人指路)", "Two Pawns (對兵局)"]);
  expect(xqOpenings(["E3+5"])).toEqual(["Elephant Opening (飛相局)"]);
  expect(xqOpenings([])).toEqual([]);
});

test("named checkmates", () => {
  // Two Red cannons on the e-file, the rear one checking over the front one.
  expect(xqMateName(parseFen("3akab2/9/9/9/9/4C4/9/4C4/9/3K5 b - - 0 1"), "w")).toBe("Double cannon mate (重炮)");
  // A cannon checks over Black's own advisor, and the general is hemmed in by its own pieces.
  expect(xqMateName(parseFen("3akp3/4a4/3p1p3/9/9/9/9/9/9/3KC4 b - - 0 1"), "w")).toBe("Smothered mate (悶宮)");
  // Not mate: no name.
  expect(xqMateName(parseFen("3akab2/9/9/9/9/9/9/9/9/4K4 b - - 0 1"), "w")).toBeNull();
});

test("a horse or better that can be taken for free is a sacrifice; a pawn push isn't", () => {
  // Red chariot to a square Black's chariot covers, undefended.
  const { move, after } = play("r2akab2/9/9/9/9/9/9/9/9/R2K5 w - - 0 1", "a1a5");
  expect(isXqSacrifice(move, after)).toBe(true);
  const quiet = play("r2akab2/9/9/9/9/9/9/9/9/R2K5 w - - 0 1", "a1b1");
  expect(isXqSacrifice(quiet.move, quiet.after)).toBe(false);
});

test("moves are graded from the evaluations, with the better move in WXF", () => {
  const moves = ["h3e3", "h10g8"];
  const evals = [
    { best: "h3e3", score: 20 },
    { best: "b10c8", score: 30 },
    { best: "h1g3", score: 400 },
  ];
  const r = reviewXqGame(moves, evals);
  expect(r[0]).toMatchObject({ san: "C2.5", grade: "best", opening: "Central Cannon (中炮)" });
  expect(r[1]).toMatchObject({ san: "H8+7", grade: "blunder", better: { uci: "b10c8", san: "H2+3" } });
  expect(reviewXqGame(moves, [])[0].grade).toBeNull();
});

test("the end of a game needs no engine", () => {
  expect(xqFinalEval(new Game())).toBeNull();
  expect(xqFinalEval(new Game("3akab2/9/9/9/9/9/9/9/9/3AKAB2 w - - 0 1"))).toEqual({ best: null, score: 0 });
  expect(xqFinalEval(new Game("3k5/3R5/3P5/9/9/9/9/9/9/4K4 b - - 0 1"))!.score).toBe(MATE);
});

test("engine lines written in WXF with move numbers", () => {
  const start = new Game().fen();
  expect(xqLine(start, ["h3e3", "h10g8", "zzzz"])).toEqual([
    { uci: "h3e3", san: "C2.5", no: "1." },
    { uci: "h10g8", san: "H8+7", no: null },
  ]);
  const after = new Game(undefined, ["h3e3"]).fen();
  expect(xqLine(after, ["h10g8", "h1g3"])[0].no).toBe("1...");
});
