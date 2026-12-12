// How hard the computer plays. Stockfish's own "Skill Level 0" is still far too strong for casual players, so the
// weaker levels make their mistakes here instead: Stockfish searches shallowly and reports its top few moves with
// scores, and we pick one of them, sometimes a clearly worse one, and now and then any legal move at all.

export type Level = "beginner" | "easy" | "medium" | "hard";

export type LevelStyle = {
  label: string;
  /** Shown under the label when picking a level. */
  blurb: string;
  /** The UCI search limit, e.g. "depth 2" or "movetime 1500". */
  go: string;
  /** How many candidate moves Stockfish reports. */
  multiPv: number;
  /** Chance of playing any legal move, good or bad. */
  randomMove: number;
  /** Candidates up to this many centipawns worse than the best are picked from at random. */
  marginCp: number;
};

export const LEVELS: Record<Level, LevelStyle> = {
  beginner: { label: "Beginner", blurb: "Still learning how the pieces move", go: "depth 1", multiPv: 10, randomMove: 0.45, marginCp: 400 },
  easy: { label: "Easy", blurb: "Plays sensibly, but leaves pieces hanging", go: "depth 2", multiPv: 6, randomMove: 0.2, marginCp: 180 },
  medium: { label: "Medium", blurb: "A solid club player who slips now and then", go: "depth 6", multiPv: 4, randomMove: 0.04, marginCp: 60 },
  hard: { label: "Hard", blurb: "Full-strength Stockfish", go: "movetime 1500", multiPv: 1, randomMove: 0, marginCp: 0 },
};

export const isLevel = (x: unknown): x is Level => typeof x === "string" && Object.hasOwn(LEVELS, x);

/** One move in UCI: chess squares (a–h, 1–8, with a promotion letter) or xiangqi squares (a–i, 1–10). */
const MOVE = "[a-i](?:10|[1-9])[a-i](?:10|[1-9])[qrbn]?";

/** "bestmove e2e4 ponder e7e5" → "e2e4". Null for any other line, or when the engine has no move. */
export function parseBestMove(line: string): string | null {
  const m = new RegExp(`^bestmove (${MOVE})(?:\\s|$)`).exec(line.trim());
  return m ? m[1] : null;
}

/** One of the engine's lines: its rank, first move, score for the side to move, the whole line, and the depth. */
export type Candidate = { rank: number; move: string; score: number; pv: string[]; depth: number };

const MATE = 100_000;

/**
 * One of the engine's candidate moves from an "info … multipv 2 score cp -35 … pv e2e4 …" line, with the score in
 * centipawns for the side to move (a mate counts as huge, sooner mates higher). Null for any other line.
 */
export function parseCandidate(line: string): Candidate | null {
  const pv = new RegExp(` pv ((?:${MOVE}\\s*)+)`).exec(line);
  const score = / score (cp|mate) (-?\d+)/.exec(line);
  if (!line.startsWith("info ") || !pv || !score) return null;
  const rank = Number(/ multipv (\d+)/.exec(line)?.[1] ?? 1);
  const n = Number(score[2]);
  const value = score[1] === "cp" ? n : n > 0 ? MATE - n : -MATE - n;
  const moves = pv[1].trim().split(/\s+/);
  const depth = Number(/ depth (\d+)/.exec(line)?.[1] ?? 0);
  return { rank, move: moves[0], score: value, pv: moves, depth };
}

/**
 * The move the computer plays. `candidates` are the engine's top moves, `best` its own answer, `legal` every
 * legal move in UCI. `rand` returns a number in [0, 1).
 */
export function chooseMove(style: LevelStyle, candidates: Pick<Candidate, "move" | "score">[], best: string | null, legal: string[], rand: () => number = Math.random): string | null {
  const pickFrom = <T,>(xs: T[]) => xs[Math.min(xs.length - 1, Math.floor(rand() * xs.length))];
  if (legal.length && rand() < style.randomMove) return pickFrom(legal);
  if (!candidates.length) return best;
  const top = Math.max(...candidates.map((c) => c.score));
  // Never throw away a forced mate the computer has found, or it just looks broken.
  const margin = top >= MATE - 100 ? 0 : style.marginCp;
  return pickFrom(candidates.filter((c) => c.score >= top - margin)).move;
}
