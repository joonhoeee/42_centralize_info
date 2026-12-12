import { Game, START_FEN, capturedPieces, legalMoves, moveUci, parseFen, perft, toFen } from "@/lib/xiangqi/rules";

test("FEN reads and writes back unchanged", () => {
  expect(toFen(parseFen(START_FEN))).toBe(START_FEN);
  const mid = "r1bakabr1/9/1cn3nc1/p1p1p1p1p/9/9/P1P1P1P1P/1CN3NC1/9/R1BAKAB1R w - - 4 3";
  expect(toFen(parseFen(mid))).toBe(mid);
  expect(() => parseFen("rnbakabnr/9 w")).toThrow();
});

test("move counts from the start match the published perft numbers", () => {
  const p = parseFen(START_FEN);
  expect(perft(p, 1)).toBe(44);
  expect(perft(p, 2)).toBe(1920);
  expect(perft(p, 3)).toBe(79666);
});

test("the two generals may never face each other on an open file", () => {
  // Red general e1, Black general e10, nothing between: Red to move can't leave the file open.
  const p = parseFen("4k4/9/9/9/9/9/9/9/4A4/4K4 w - - 0 1");
  expect(legalMoves(p).map(moveUci)).not.toContain("e2d1"); // moving the advisor would open the file
});

test("no legal moves loses, whether or not in check", () => {
  // A chariot next to the Black general, guarded by a soldier; stepping to e10 would face the Red general.
  const mate = new Game("3k5/3R5/3P5/9/9/9/9/9/9/4K4 b - - 0 1");
  expect(mate.inCheck()).toBe(true);
  expect(mate.end()).toEqual({ winner: "w", reason: "checkmate" });
  // Stalemate: Black can't move but isn't in check — in xiangqi that is a loss too.
  // The soldier covers d9 and e10 would face the Red general, but nothing attacks d10.
  const stale = new Game("3k5/9/3P5/9/9/9/9/9/9/4K4 b - - 0 1");
  expect(stale.inCheck()).toBe(false);
  expect(stale.end()).toEqual({ winner: "w", reason: "stalemate" });
});

test("only generals, advisors and elephants left is a draw", () => {
  expect(new Game("3akab2/9/9/9/9/9/9/9/9/3AKAB2 w - - 0 1").end()).toEqual({ winner: null, reason: "material" });
  expect(new Game("3akab2/9/9/9/9/9/9/9/9/3AKAR2 w - - 0 1").end()).toBeNull();
});

test("repeating with perpetual check loses for the checker; plain repetition is a draw", () => {
  const quiet = new Game(START_FEN);
  for (let i = 0; i < 2; i++) for (const m of ["b1c3", "b10c8", "c3b1", "c8b10"]) quiet.play(m);
  expect(quiet.end()).toEqual({ winner: null, reason: "repetition" });
  // Red's chariot checks along the file and back; Black's general steps aside and back.
  const perpetual = new Game("4k4/9/9/9/9/9/9/9/9/R2K5 w - - 0 1");
  for (const m of ["a1a10", "e10e9", "a10a9", "e9e10"]) perpetual.play(m);
  for (let i = 0; i < 2; i++) for (const m of ["a9a10", "e10e9", "a10a9", "e9e10"]) perpetual.play(m);
  expect(perpetual.end()).toEqual({ winner: "b", reason: "perpetual-check" });
});

test("captured pieces and the points lead", () => {
  const g = new Game(START_FEN, ["h3h10"]); // cannon takes the horse
  const m = capturedPieces(g.position);
  expect(m.captured.w).toEqual(["n"]);
  expect(m.captured.b).toEqual([]);
  expect(m.advantage.w).toBe(4);
});
