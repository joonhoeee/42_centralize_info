import { materialOf } from "@/lib/chess/material";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

test("nothing captured at the start", () => {
  expect(materialOf(START)).toEqual({ captured: { w: [], b: [] }, advantage: { w: 0, b: 0 } });
});

test("captures for each side, most valuable first, with the points lead", () => {
  // White is missing a knight and a pawn; black is missing its queen.
  const m = materialOf("rnb1kbnr/pppppppp/8/8/8/8/PPPPPPP1/R1BQKBNR w KQkq - 0 1");
  expect(m.captured.w).toEqual(["q"]);
  expect(m.captured.b).toEqual(["n", "p"]);
  expect(m.advantage).toEqual({ w: 5, b: 0 });
});

test("a promoted pawn isn't shown as captured", () => {
  // White promoted the a-pawn to a second queen; nothing was taken from white.
  const m = materialOf("Qnbqkbnr/1ppppppp/8/8/8/8/1PPPPPPP/RNBQKBNR b KQk - 0 1");
  expect(m.captured.b).toEqual([]);
  expect(m.captured.w).toEqual(["r", "p"]);
});
