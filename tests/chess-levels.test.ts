import { LEVELS, parseBestMove } from "@/lib/chess/levels";

test("the engine's answer is read from its bestmove line", () => {
  expect(parseBestMove("bestmove e2e4 ponder e7e5")).toBe("e2e4");
  expect(parseBestMove("bestmove e7e8q")).toBe("e7e8q");
  expect(parseBestMove("bestmove (none)")).toBeNull();
  expect(parseBestMove("info depth 3 score cp 20")).toBeNull();
});

test("three levels: skill and thinking time", () => {
  expect(LEVELS).toEqual({
    easy: { label: "Easy", skill: 0, movetimeMs: 100 },
    medium: { label: "Medium", skill: 8, movetimeMs: 400 },
    hard: { label: "Hard", skill: 20, movetimeMs: 1500 },
  });
});
