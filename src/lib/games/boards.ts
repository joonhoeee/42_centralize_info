// The leaderboard's tabs: the three pasted games, then the dashboard's own game, which is ranked by the week.
// Kept out of the page components on purpose: the server page reads this list, and a server page cannot
// read values exported from a "use client" file.
import { GAMES, type Game } from "./parse";

export type BoardGame = Game | "stack";
export const BOARDS: { id: BoardGame; label: string }[] = [...GAMES, { id: "stack", label: "42 Stack" }];

/** The tab a `?game=` value asks for, or undefined when it names no board. */
export function boardFromQuery(value: unknown): BoardGame | undefined {
  return BOARDS.find((b) => b.id === value)?.id;
}
