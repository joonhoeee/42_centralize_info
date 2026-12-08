// Which results Black Hole Run could really have produced. (Weeks are shared with 42 Stack: src/lib/stack/rules.ts.)
import { CLEAR_POINTS, COFFEES, COFFEE_POINTS, DOTS, DOT_POINTS } from "./engine";

/** What the page reports when a game ends. `round` is the round the player had reached. */
export type RunResult = { score: number; round: number; ticks: number; ms: number };

/** The most one round can give: every dot, every coffee, and all three black holes cleared on each coffee. */
export const MOST_PER_ROUND = DOTS * DOT_POINTS + COFFEES * (COFFEE_POINTS + CLEAR_POINTS * (1 + 2 + 4));
const MIN_MS_PER_TICK = 40;
const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;

/**
 * Could the game have produced this? It cannot prove a score is honest (the game runs in the player's
 * browser); it only refuses numbers the rules make impossible.
 */
export function plausibleRun(r: unknown): r is RunResult {
  if (typeof r !== "object" || r === null) return false;
  const { score, round, ticks, ms } = r as Record<string, unknown>;
  if (!whole(score) || !whole(round) || !whole(ticks) || !whole(ms)) return false;
  if (round < 1 || round > 500 || ticks < 1) return false;
  if (score > round * MOST_PER_ROUND) return false;
  if (ticks < (round - 1) * (DOTS + COFFEES)) return false; // each earlier round took a tick per dot at least
  return ms >= ticks * MIN_MS_PER_TICK;
}
