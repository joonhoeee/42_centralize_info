// Which Moulinette Rush results could really have come from the game. (Weeks are shared with 42 Stack: src/lib/stack/rules.ts.)
import { RANKED_DURATION, accuracyOf, isDuration, isRanked, wpmOf } from "./engine";

/**
 * What the page sends when a ranked run ends: the counts, not the score. The server works the score out itself.
 * `chars` are the characters that count for WPM; `correct` and `keystrokes` give accuracy.
 */
export type RushResult = { duration: typeof RANKED_DURATION; chars: number; keystrokes: number; correct: number };

/** Faster than the fastest typists on record: anything above is refused. */
export const MAX_WPM = 300;
/** Raw speed allows a little more, for mistakes typed at full speed. */
export const MAX_RAW = 350;
const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;

/**
 * Could the game have produced this? It cannot prove a run is honest (the game runs in the player's browser);
 * it only refuses numbers the rules make impossible.
 */
export function plausibleRush(r: unknown): r is RushResult {
  if (typeof r !== "object" || r === null) return false;
  const { duration, chars, keystrokes, correct } = r as Record<string, unknown>;
  if (!isDuration(duration) || !isRanked(duration) || !whole(chars) || !whole(keystrokes) || !whole(correct)) return false;
  if (keystrokes < 1 || correct > keystrokes) return false;
  if (chars > correct) return false; // every counted character was a correct keystroke at least once
  const ms = duration * 1000;
  return wpmOf(chars, ms) <= MAX_WPM && wpmOf(keystrokes, ms) <= MAX_RAW;
}

/** A run of a practice length (15 or 60 seconds): playable, but never on the board. */
export function practiceRun(r: unknown): boolean {
  const duration = typeof r === "object" && r !== null ? (r as Record<string, unknown>).duration : undefined;
  return isDuration(duration) && !isRanked(duration);
}

/** The score that goes on the board: WPM over the full run, and accuracy as a whole percent. */
export function rushScore(r: RushResult): { wpm: number; accuracy: number } {
  return { wpm: wpmOf(r.chars, r.duration * 1000), accuracy: accuracyOf(r.correct, r.keystrokes) };
}
