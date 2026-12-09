// How hard the computer plays: Stockfish's own skill setting plus how long it may think per move.

export type Level = "easy" | "medium" | "hard";

export const LEVELS: Record<Level, { label: string; skill: number; movetimeMs: number }> = {
  easy: { label: "Easy", skill: 0, movetimeMs: 100 },
  medium: { label: "Medium", skill: 8, movetimeMs: 400 },
  hard: { label: "Hard", skill: 20, movetimeMs: 1500 },
};

export const isLevel = (x: unknown): x is Level => x === "easy" || x === "medium" || x === "hard";

/** "bestmove e2e4 ponder e7e5" → "e2e4". Null for any other line, or when the engine has no move. */
export function parseBestMove(line: string): string | null {
  const m = /^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(line.trim());
  return m ? m[1] : null;
}
