import { pgnDate, pgnResult, toPgn } from "@/lib/chess/pgn";

test("results in PGN's notation", () => {
  expect(pgnResult("w")).toBe("1-0");
  expect(pgnResult("b")).toBe("0-1");
  expect(pgnResult(null)).toBe("1/2-1/2");
  expect(pgnResult(undefined)).toBe("*");
});

test("dates as YYYY.MM.DD", () => {
  expect(pgnDate(new Date(2026, 0, 5))).toBe("2026.01.05");
});

test("the whole game with headers, moves in ordinary notation, and the result at the end", () => {
  // Fool's mate, then a promotion-free check that UCI moves are read correctly.
  const pgn = toPgn(["f2f3", "e7e5", "g2g4", "d8h4"], { event: "vs Computer", white: "You", black: "Stockfish (Easy)", result: "0-1", date: new Date(2026, 11, 11) });
  expect(pgn).toContain('[Event "vs Computer"]');
  expect(pgn).toContain('[Date "2026.12.11"]');
  expect(pgn).toContain('[White "You"]');
  expect(pgn).toContain('[Black "Stockfish (Easy)"]');
  expect(pgn).toContain('[Result "0-1"]');
  expect(pgn.trim().endsWith("1. f3 e5 2. g4 Qh4# 0-1")).toBe(true);
});

test("a game still going ends in *", () => {
  expect(toPgn([], { event: "x", white: "a", black: "b", result: "*" }).trim().endsWith("*")).toBe(true);
});
