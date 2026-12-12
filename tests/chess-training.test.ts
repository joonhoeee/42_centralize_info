import { Chess } from "chess.js";
import { DRILLS, OPENING_LINES, drillState, lineMoves, randomSquare } from "@/lib/chess/training";

test("drill positions are legal and not already over", () => {
  expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length);
  for (const d of DRILLS) {
    const c = new Chess(d.fen);
    expect(c.isGameOver(), d.id).toBe(false);
  }
});

test("opening lines are legal, and each is a named opening", () => {
  expect(new Set(OPENING_LINES.map((l) => l.id)).size).toBe(OPENING_LINES.length);
  for (const l of OPENING_LINES) {
    expect(lineMoves(l).length, l.id).toBe(l.moves.length);
    expect(l.about.length, l.id).toBeGreaterThan(100);
    for (const mv of l.moves) expect(mv.note.length, `${l.id} ${mv.san}`).toBeGreaterThan(5);
    // Lines end on your own move, so the last thing you do is play the book move.
    expect((l.moves.length % 2 === 1) === (l.side === "w"), l.id).toBe(true);
  }
  expect(lineMoves(OPENING_LINES[0]).slice(0, 3)).toEqual(["e2e4", "e7e5", "g1f3"]);
});

const kq = DRILLS.find((d) => d.id === "kq")!;
const kpWin = DRILLS.find((d) => d.id === "kp-win")!;
const kpDraw = DRILLS.find((d) => d.id === "kp-draw")!;

test("mate drills are won by mate and lost by stalemate or running out of moves", () => {
  expect(drillState(kq, []).state).toBe("playing");
  // A mating position reached directly.
  const mate = { ...kq, fen: "7k/8/6K1/8/8/8/8/Q7 w - - 0 1" };
  expect(drillState(mate, ["a1a8"])).toEqual({ state: "won", reason: "Checkmate in 1 move!" });
  const stalemate = { ...kq, fen: "7k/8/5K2/8/8/8/8/6Q1 w - - 0 1" };
  expect(drillState(stalemate, ["g1g6"]).state).toBe("lost");
  const short = { ...kq, limit: 1 };
  expect(drillState(short, ["d1d2", "e5e4"]).state).toBe("lost");
});

test("the promote drill needs the new queen to survive a move", () => {
  const moves = ["e6d6", "e8d8", "e5e6", "d8e8", "e6e7", "e8f7", "d6d7", "f7f6", "e7e8q"];
  expect(drillState(kpWin, moves).state).toBe("playing");
  expect(drillState(kpWin, [...moves, "f6g5"]).state).toBe("won");
});

test("the draw drill is lost when the pawn promotes and won by holding on", () => {
  expect(drillState({ ...kpDraw, limit: 1 }, ["e1e2", "e5d4"]).state).toBe("won");
  const lost = { ...kpDraw, fen: "8/8/8/8/8/8/3kp3/7K w - - 0 1" };
  expect(drillState(lost, ["h1g2", "e2e1q"]).state).toBe("lost");
});

test("random squares are real squares and never repeat the last one", () => {
  let last = "a1";
  for (let i = 0; i < 50; i++) {
    const s = randomSquare(Math.random, last);
    expect(s).toMatch(/^[a-h][1-8]$/);
    expect(s).not.toBe(last);
    last = s;
  }
});
