import type { Game, Score, ScoreRow } from "./parse";

/** Best first. Wordle and Contexto: solved, then fewer guesses, then fewer hints. Krillion: more points. Ties: who posted first. */
function compare(game: Game, a: ScoreRow, b: ScoreRow): number {
  return sameScore(game, a, b) ? a.postedAt - b.postedAt : better(game, a, b);
}
function better(game: Game, a: Score, b: Score): number {
  if (game === "krillion") return b.value - a.value;
  if (a.solved !== b.solved) return a.solved ? -1 : 1;
  return a.value - b.value || a.hints - b.hints;
}
function sameScore(game: Game, a: Score, b: Score): boolean {
  return better(game, a, b) === 0;
}

/** Sorted best first, with a rank; equal scores share one (1, 1, 3). */
export function rank(game: Game, rows: ScoreRow[]): (ScoreRow & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => compare(game, a, b));
  const out: (ScoreRow & { rank: number })[] = [];
  sorted.forEach((row, i) => {
    const prev = out[i - 1];
    out.push({ ...row, rank: prev && sameScore(game, prev, row) ? prev.rank : i + 1 });
  });
  return out;
}

const plural = (n: number, word: string, many = word + "s") => `${n.toLocaleString("en-US")} ${n === 1 ? word : many}`;

/** The score in words, as shown on the board. */
export function scoreLabel(s: Score): string {
  if (s.game === "wordle") return s.solved ? `${s.value}/6` : "X/6";
  if (s.game === "krillion") return `${s.value.toLocaleString("en-US")} pts`;
  const tries = plural(s.value, "guess", "guesses") + (s.hints ? `, ${plural(s.hints, "hint")}` : "");
  return s.solved ? tries : `gave up after ${tries}`;
}

const DAY_MS = 86_400_000;
const KL_OFFSET_MS = 8 * 3_600_000;
/** Whole days since 1970, counted where 42KL is (UTC+8, no summer time). */
export function klDay(ms: number): number {
  return Math.floor((ms + KL_OFFSET_MS) / DAY_MS);
}

const WORDLE_ZERO_DAY = Date.UTC(2021, 5, 19) / DAY_MS; // Wordle #0

/**
 * Which puzzle number is today's. Wordle's follows the calendar. For the other two we do not know the
 * start date, so they count on from the earliest post on record (`anchor`); with none, today is unknown.
 */
export function todaysPuzzle(game: Game, now: number, anchor: { puzzle: number; postedAt: number } | null): number | null {
  if (game === "wordle") return klDay(now) - WORDLE_ZERO_DAY;
  return anchor ? anchor.puzzle + klDay(now) - klDay(anchor.postedAt) : null;
}
