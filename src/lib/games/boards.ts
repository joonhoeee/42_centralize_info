// The leaderboard's cards: the three pasted games, then the dashboard's own game, which is ranked by the week.
// Kept out of the page components on purpose: a server page cannot read values exported from a "use client" file.
import { GAMES, type Game } from "./parse";

export type BoardGame = Game | "stack";
export const BOARDS: { id: BoardGame; label: string }[] = [...GAMES, { id: "stack", label: "42 Stack" }];
