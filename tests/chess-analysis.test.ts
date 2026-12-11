import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { MATE, finalEval, gradeCounts, gradeFor, isSacrifice, lineSan, lossFor, mateName, openingKey, openingOf, reviewGame, whiteShare, type PositionEval } from "@/lib/chess/analysis";
import { evalText } from "@/components/chess/GameReview";

const openings: Record<string, string> = JSON.parse(readFileSync("public/chess/openings.json", "utf8"));

const play = (uci: string[]) => {
  const c = new Chess();
  let last;
  for (const m of uci) last = c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return { chess: c, last: last! };
};

test("grades by how much was lost", () => {
  expect(gradeFor(300, true)).toBe("best");
  expect(gradeFor(10, false)).toBe("best");
  expect(gradeFor(40, false)).toBe("good");
  expect(gradeFor(100, false)).toBe("inaccuracy");
  expect(gradeFor(200, false)).toBe("mistake");
  expect(gradeFor(500, false)).toBe("blunder");
});

test("loss is from the mover's side, and winning by more than 10 pawns counts the same", () => {
  expect(lossFor("w", 100, -200)).toBe(300);
  expect(lossFor("b", 100, -200)).toBe(0);
  expect(lossFor("b", -100, 200)).toBe(300);
  expect(lossFor("w", MATE - 3, 1500)).toBe(0);
});

test("finished positions need no engine", () => {
  expect(finalEval(play(["f2f3", "e7e5", "g2g4", "d8h4"]).chess)).toEqual({ best: null, score: -MATE });
  expect(finalEval(new Chess())).toBeNull();
});

test("named checkmates", () => {
  const fools = play(["f2f3", "e7e5", "g2g4", "d8h4"]);
  expect(mateName(fools.chess, fools.last, 4)).toBe("Fool's Mate");
  const scholars = play(["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6", "h5f7"]);
  expect(mateName(scholars.chess, scholars.last, 7)).toBe("Scholar's Mate");
  const back = new Chess("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1");
  const m = back.move("Ra8");
  expect(mateName(back, m, 40)).toBe("Back-rank mate");
  const smother = new Chess("6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1");
  const s = smother.move("Nf7");
  expect(mateName(smother, s, 40)).toBe("Smothered mate");
});

test("the opening is named, and its moves are book", () => {
  expect(Object.keys(openings).length).toBeGreaterThan(3000);
  const moves = ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "a7a6"];
  const r = reviewGame(moves, [], openings);
  expect(r.every((m) => m.grade === "book")).toBe(true);
  expect(openingOf(r)).toBe("B90 Sicilian Defense: Najdorf Variation");
  expect(openings[openingKey(new Chess().fen())]).toBeUndefined();
});

test("after the book, moves are graded and the better move is given", () => {
  // 1. a3 (not book here: no openings passed) e5 2. Kd2?? — pretend scores.
  const moves = ["a2a3", "e7e5"];
  const evals: PositionEval[] = [
    { best: "e2e4", score: 30 },
    { best: "e7e5", score: -10 },
    { best: "g1f3", score: -400 },
  ];
  const [w, b] = reviewGame(moves, evals, {});
  expect(w.grade).toBe("good");
  expect(w.better).toEqual({ uci: "e2e4", san: "e4" });
  expect(b.grade).toBe("best");
  expect(b.better).toBeNull();
  expect(gradeCounts([w, b], "w").good).toBe(1);
  // Not yet analysed: no grade.
  expect(reviewGame(moves, [evals[0]], {})[0].grade).toBeNull();
});

test("castling, en passant and promotion are noted", () => {
  const r = reviewGame(["e2e4", "a7a6", "e4e5", "d7d5", "e5d6", "a6a5", "g1f3", "a5a4", "f1e2", "a4a3", "e1g1"], [], {});
  expect(r[4].notes).toContain("En passant");
  expect(r[10].notes).toContain("Castles kingside");
});

test("evaluations shown as pawns or mate counts", () => {
  expect(evalText(140)).toBe("+1.4");
  expect(evalText(-35)).toBe("−0.3");
  expect(evalText(0)).toBe("0.0");
  expect(evalText(MATE - 3)).toBe("#3");
  expect(evalText(-(MATE - 2))).toBe("−#2");
});

test("a sacrifice is a knight or more left where it can be taken for less", () => {
  const sac = play(["e2e4", "h7h6", "g1f3", "a7a6", "f3g5"]); // the knight steps next to the h6 pawn
  expect(isSacrifice(sac.last, sac.chess)).toBe(true);
  const safe = play(["e2e4", "e7e5", "g1f3"]);
  expect(isSacrifice(safe.last, safe.chess)).toBe(false);
  const pawn = play(["e2e4", "d7d5"]); // pawns don't count
  expect(isSacrifice(pawn.last, pawn.chess)).toBe(false);
});

const flat = (n: number): PositionEval[] => Array.from({ length: n }, () => ({ best: null, score: 0, second: 0 }));

test("the best move as a sound sacrifice is Brilliant", () => {
  const moves = ["e2e4", "h7h6", "g1f3", "a7a6", "f3g5"];
  const evals = flat(6);
  evals[4] = { best: "f3g5", score: 60, second: 40 };
  evals[5] = { best: null, score: 50 };
  expect(reviewGame(moves, evals, {})[4].grade).toBe("brilliant");
  // The same sacrifice when it loses is just a mistake or worse.
  evals[4] = { best: "d2d4", score: 60, second: 40 };
  evals[5] = { best: null, score: -300 };
  expect(reviewGame(moves, evals, {})[4].grade).toBe("blunder");
});

test("the only good move is Great, but not a plain recapture", () => {
  const moves = ["e2e4", "e7e5", "g1f3"];
  const evals = flat(4);
  evals[2] = { best: "g1f3", score: 30, second: -200 };
  evals[3] = { best: null, score: 30 };
  expect(reviewGame(moves, evals, {})[2].grade).toBe("great");
  evals[2] = { best: "g1f3", score: 30, second: 0 };
  expect(reviewGame(moves, evals, {})[2].grade).toBe("best");
  const recapture = ["e2e4", "d7d5", "e4d5", "d8d5"];
  const ev = flat(5);
  ev[3] = { best: "d8d5", score: 0, second: -300 };
  ev[4] = { best: null, score: 0 };
  expect(reviewGame(recapture, ev, {})[3].grade).toBe("best");
});

test("engine lines are written out with move numbers, up to 20 moves", () => {
  const start = new Chess().fen();
  expect(lineSan(start, ["e2e4", "e7e5", "g1f3"])).toEqual([
    { uci: "e2e4", san: "e4", no: "1." },
    { uci: "e7e5", san: "e5", no: null },
    { uci: "g1f3", san: "Nf3", no: "2." },
  ]);
  const black = play(["e2e4"]).chess.fen();
  expect(lineSan(black, ["e7e5", "g1f3"]).map((m) => m.no)).toEqual(["1...", "2."]);
  // An illegal move (a stale line) ends it.
  expect(lineSan(start, ["e2e4", "e2e4"])).toHaveLength(1);
  // Knights shuffling out and back: legal forever, so only the 20-move cap stops it.
  const shuffle = (n: number) => Array.from({ length: n }, (_, i) => ["g1f3", "g8f6", "f3g1", "f6g8"][i % 4]);
  expect(lineSan(start, shuffle(30), 20)).toHaveLength(30);
  expect(lineSan(start, shuffle(60), 20)).toHaveLength(40);
});

test("the eval bar is half full when level and fills towards the side ahead", () => {
  expect(whiteShare(0)).toBe(50);
  expect(whiteShare(300)).toBeGreaterThan(70);
  expect(whiteShare(-300)).toBeLessThan(30);
  expect(whiteShare(MATE - 2)).toBe(100);
  expect(whiteShare(-(MATE - 2))).toBe(0);
});
