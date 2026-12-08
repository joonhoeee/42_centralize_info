// Rules around the game: which week a score belongs to, and which results the game could really have produced.
import { HARD_DROP_POINTS, HEIGHT, ROWS_PER_LEVEL, ROW_POINTS, WIDTH } from "./engine";

const WEEK_MS = 7 * 86_400_000;
// The board starts fresh every Monday 08:00 in Malaysia (GMT+8), which is Monday 00:00 UTC.
const FIRST_MONDAY = Date.UTC(1970, 0, 5);

/** Whole weeks since the first Monday of 1970; changes every Monday 08:00 GMT+8. */
export function weekOf(ms: number): number {
  return Math.floor((ms - FIRST_MONDAY) / WEEK_MS);
}
export function weekStart(week: number): number {
  return FIRST_MONDAY + week * WEEK_MS;
}
/** "Week of 7 Dec": the Monday it starts on, as dated in Malaysia. */
export function weekTitle(week: number): string {
  const monday = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kuala_Lumpur" }).format(weekStart(week));
  return `Week of ${monday}`;
}

/** What the page reports when a game ends. */
export type Result = { score: number; rows: number; placed: number; ms: number };

const MAX_SQUARES = 5; // the biggest shape
const MIN_MS_PER_SHAPE = 60;
const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;

/**
 * Could the game have produced this? It cannot prove a score is honest (the game runs in the player's
 * browser); it only refuses numbers the rules make impossible.
 */
export function plausible(r: unknown): r is Result {
  if (typeof r !== "object" || r === null) return false;
  const { score, rows, placed, ms } = r as Record<string, unknown>;
  if (!whole(score) || !whole(rows) || !whole(placed) || !whole(ms)) return false;
  if (placed < 1 || placed > 100_000) return false;
  if (rows > Math.floor((placed * MAX_SQUARES) / WIDTH)) return false; // a row needs ten squares
  if (ms < placed * MIN_MS_PER_SHAPE) return false;
  const topLevel = 1 + Math.floor(rows / ROWS_PER_LEVEL);
  const mostForRows = Math.ceil(rows / 4) * ROW_POINTS[4] * topLevel;
  const mostForDrops = placed * HARD_DROP_POINTS * HEIGHT;
  return score <= mostForRows + mostForDrops;
}
