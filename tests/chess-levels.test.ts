import { LEVELS, chooseMove, isLevel, parseBestMove, parseCandidate, type Candidate } from "@/lib/chess/levels";

test("the engine's answer is read from its bestmove line", () => {
  expect(parseBestMove("bestmove e2e4 ponder e7e5")).toBe("e2e4");
  expect(parseBestMove("bestmove e7e8q")).toBe("e7e8q");
  expect(parseBestMove("bestmove (none)")).toBeNull();
  expect(parseBestMove("info depth 3 score cp 20")).toBeNull();
});

test("four levels, weakest first, and old saved levels still load", () => {
  expect(Object.keys(LEVELS)).toEqual(["beginner", "easy", "medium", "hard"]);
  for (const l of ["beginner", "easy", "medium", "hard"]) expect(isLevel(l)).toBe(true);
  expect(isLevel("toString")).toBe(false);
  expect(isLevel("expert")).toBe(false);
  // Each level is at least as careful as the one below it.
  const order = Object.values(LEVELS);
  for (let i = 1; i < order.length; i++) {
    expect(order[i].randomMove).toBeLessThanOrEqual(order[i - 1].randomMove);
    expect(order[i].marginCp).toBeLessThanOrEqual(order[i - 1].marginCp);
  }
  expect(LEVELS.hard).toMatchObject({ randomMove: 0, marginCp: 0, multiPv: 1 });
});

test("candidate moves are read from info lines, mates scored above any material", () => {
  expect(parseCandidate("info depth 2 seldepth 2 multipv 3 score cp -35 nodes 40 nps 1 time 1 pv g1f3 d7d5")).toEqual({ rank: 3, move: "g1f3", score: -35, pv: ["g1f3", "d7d5"], depth: 2 });
  expect(parseCandidate("info depth 5 score cp 12 upperbound nodes 9 pv e2e4")).toEqual({ rank: 1, move: "e2e4", score: 12, pv: ["e2e4"], depth: 5 });
  expect(parseCandidate("info depth 9 multipv 1 score cp 5 pv e7e8q d8e8 a2a4")!.pv).toEqual(["e7e8q", "d8e8", "a2a4"]);
  expect(parseCandidate("info depth 4 multipv 1 score mate 2 pv d1h5 g7g6")!.score).toBeGreaterThan(90_000);
  expect(parseCandidate("info depth 4 multipv 2 score mate -1 pv a2a3")!.score).toBeLessThan(-90_000);
  expect(parseCandidate("info string NNUE enabled")).toBeNull();
  expect(parseCandidate("bestmove e2e4")).toBeNull();
});

const cands: Pick<Candidate, "rank" | "move" | "score">[] = [
  { rank: 1, move: "a", score: 100 },
  { rank: 2, move: "b", score: 50 },
  { rank: 3, move: "c", score: -300 },
];
const legal = ["a", "b", "c", "x", "y"];
const seq = (...xs: number[]) => () => xs.shift()!;

test("hard always plays the best move", () => {
  expect(chooseMove(LEVELS.hard, cands, "a", legal, seq(0, 0.99))).toBe("a");
});

test("weaker levels pick within their margin, and sometimes any legal move", () => {
  const medium = LEVELS.medium; // margin 60: a or b
  expect(chooseMove(medium, cands, "a", legal, seq(0.5, 0.99))).toBe("b");
  expect(chooseMove(medium, cands, "a", legal, seq(0.5, 0))).toBe("a");
  // A random move when the first draw is under the level's chance.
  expect(chooseMove(LEVELS.beginner, cands, "a", legal, seq(0.1, 0.99))).toBe("y");
  // Beginner's margin reaches the losing move too.
  expect(chooseMove(LEVELS.beginner, cands, "a", legal, seq(0.9, 0.99))).toBe("c");
});

test("a found mate is never thrown away by the margin, and no candidates falls back to the engine's move", () => {
  const mate: Pick<Candidate, "rank" | "move" | "score">[] = [{ rank: 1, move: "m", score: 99_998 }, ...cands];
  expect(chooseMove(LEVELS.easy, mate, "m", legal, seq(0.9, 0.99))).toBe("m");
  expect(chooseMove(LEVELS.easy, [], "e2e4", legal, seq(0.9))).toBe("e2e4");
});

test("xiangqi moves, with two-digit ranks, are read too", () => {
  expect(parseBestMove("bestmove b10c8 ponder h3e3")).toBe("b10c8");
  expect(parseBestMove("bestmove h3e3")).toBe("h3e3");
  expect(parseCandidate("info depth 8 seldepth 9 multipv 1 score cp 28 nodes 1 pv c1e3 b10c8 b1d2")!.pv).toEqual(["c1e3", "b10c8", "b1d2"]);
});
