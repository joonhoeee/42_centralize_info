import { parsePgn, pgnDate, pgnResult, toPgn } from "@/lib/chess/pgn";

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

test("a pasted game with headers, clock comments and a result is read", () => {
  const g = parsePgn('[Event "Live"]\n[White "alice"]\n[Black "bob"]\n[Result "1-0"]\n\n1. e4 {[%clk 0:03:00]} e5 2. Nf3 Nc6 3. Bb5 1-0\n');
  expect(g).toEqual({ ok: true, moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5"], white: "alice", black: "bob" });
});

test("bare moves work, with default names", () => {
  expect(parsePgn("1. d4 d5 2. c4")).toEqual({ ok: true, moves: ["d2d4", "d7d5", "c2c4"], white: "White", black: "Black" });
});

test("what can't be reviewed says why", () => {
  expect(parsePgn("   ")).toEqual({ ok: false, error: "Paste a game first." });
  const bad = parsePgn("1. e4 e5 2. Nf9");
  expect(bad.ok).toBe(false);
  expect(!bad.ok && bad.error).toMatch(/Couldn't read that game/);
  const setup = parsePgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 *');
  expect(!setup.ok && setup.error).toMatch(/set-up position/);
  expect(parsePgn('[White "a"]\n\n*')).toEqual({ ok: false, error: "That game has no moves to review." });
});
