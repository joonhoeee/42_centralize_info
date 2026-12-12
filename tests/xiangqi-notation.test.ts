import { Game, START_FEN } from "@/lib/xiangqi/rules";
import { wxfLine } from "@/lib/xiangqi/notation";

const line = (moves: string[], fen = START_FEN) => {
  const g = new Game(fen, moves);
  return wxfLine(g.positions, g.moves);
};

test("common opening moves in WXF", () => {
  // Central cannon, horse defence, chariot out.
  expect(line(["h3e3", "h10g8", "h1g3", "i10h10", "i1h1"])).toEqual(["C2.5", "H8+7", "H2+3", "R9.8", "R1.2"]);
  // Elephant and advisor, and a Black soldier forward (Black counts files from its own right, so g is 7).
  expect(line(["c1e3", "g7g6", "f1e2"])).toEqual(["E7+5", "P7+1", "A4+5"]);
});

test("two pieces on one file are told apart as front and rear", () => {
  // Both Red cannons on file e (WXF file 5): moving the front one sideways.
  const fen = "4k4/9/9/9/9/4C4/9/4C4/9/3K5 w - - 0 1";
  expect(line(["e5a5"], fen)).toEqual(["C+.9"]);
  expect(line(["e3a3"], fen)).toEqual(["C-.9"]);
});

import { parseRecord, toRecord } from "@/lib/xiangqi/record";

test("a copied game reads back to the same moves", () => {
  const moves = ["h3e3", "h10g8", "h1g3", "i10h10", "i1h1", "b10c8", "b3b7"];
  const text = toRecord(moves, { event: "Casual", red: "alice", black: "bob", result: "*", date: new Date(2026, 11, 12) });
  expect(text).toContain('[Red "alice"]');
  expect(text).toContain("1. C2.5 H8+7 2. H2+3 R9.8");
  expect(parseRecord(text)).toEqual({ ok: true, moves, red: "alice", black: "bob" });
});

test("pasted games in other notations", () => {
  expect(parseRecord("1. h3e3 h10g8")).toMatchObject({ ok: true, moves: ["h3e3", "h10g8"] });
  // ICCS counts ranks from 0.
  expect(parseRecord("1. h2-e2 h9-g7")).toMatchObject({ ok: true, moves: ["h3e3", "h10g8"] });
  // N for horse and = for sideways, as some sites write.
  expect(parseRecord("1. c2=5 n8+7")).toMatchObject({ ok: true, moves: ["h3e3", "h10g8"] });
  expect(parseRecord("1. C2.5 K5+5")).toEqual({ ok: false, error: 'Move 1 for Black ("K5+5") isn\'t a legal move here.' });
  expect(parseRecord("")).toMatchObject({ ok: false });
});
