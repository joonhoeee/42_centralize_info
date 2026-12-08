// The leaderboard's cards: the three pasted games, then the dashboard's own games, which are ranked by the week.
// Kept out of the page components on purpose: a server page cannot read values exported from a "use client" file.
import { GAMES, type Game } from "./parse";

export type BoardGame = Game | "stack" | "run";
export const BOARDS: { id: BoardGame; label: string }[] = [...GAMES, { id: "stack", label: "42 Stack" }, { id: "run", label: "Black Hole Run" }];

/** The dashboard's own games: where each is played. Their boards run Monday 08:00 to Monday 08:00 (GMT+8). */
export const OWN_GAMES: Partial<Record<BoardGame, { href: string; label: string }>> = {
  stack: { href: "/stack", label: "42 Stack" },
  run: { href: "/run", label: "Black Hole Run" },
};
