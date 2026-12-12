import { wxfLine } from "@/lib/xiangqi/notation";
import { Game, inCheckFor, parseFen } from "@/lib/xiangqi/rules";
import { XQ_DRILLS, XQ_OPENING_LINES, xqDrillState, xqLineMoves } from "@/lib/xiangqi/training";

test("drills start from legal, unfinished positions with Red to move", () => {
  expect(new Set(XQ_DRILLS.map((d) => d.id)).size).toBe(XQ_DRILLS.length);
  for (const d of XQ_DRILLS) {
    const p = parseFen(d.fen);
    expect(p.turn, d.id).toBe("w");
    // The side not to move can't already be in check (which would include generals facing on an open file).
    expect(inCheckFor(p, "b"), d.id).toBe(false);
    expect(new Game(d.fen).end(), d.id).toBeNull();
    expect(xqDrillState(d, []).state).toBe("playing");
  }
});

test("a drill is won by mate and lost when out of moves", () => {
  const d = XQ_DRILLS.find((x) => x.id === "r-k")!;
  expect(xqDrillState({ ...d, limit: 1 }, ["a1a2", "e9e10"]).state).toBe("lost");
  const mateInOne = { ...d, fen: "4k4/9/4P4/9/9/9/9/9/9/R4K3 w - - 0 1" };
  expect(xqDrillState(mateInOne, ["a1a10"])).toEqual({ state: "won", reason: "Checkmate in 1 move!" });
});

test("opening lines are legal, end on your move, and every move has a note", () => {
  expect(new Set(XQ_OPENING_LINES.map((l) => l.id)).size).toBe(XQ_OPENING_LINES.length);
  for (const line of XQ_OPENING_LINES) {
    const g = new Game(undefined, xqLineMoves(line));
    expect(g.end(), line.id).toBeNull();
    // The last move is the learner's.
    const lastMover = line.moves.length % 2 === 1 ? "w" : "b";
    expect(lastMover, line.id).toBe(line.side);
    for (const m of line.moves) expect(m.note.length, `${line.id} ${m.uci}`).toBeGreaterThan(10);
    expect(line.about.length).toBeGreaterThan(80);
  }
});

test("the main line reads as expected in WXF", () => {
  const line = XQ_OPENING_LINES.find((l) => l.id === "cannon-screen-horses")!;
  const g = new Game(undefined, xqLineMoves(line));
  expect(wxfLine(g.positions, g.moves)).toEqual(["C2.5", "H8+7", "H2+3", "R9.8", "R1.2", "H2+3", "P7+1", "P7+1", "R2+6"]);
});
