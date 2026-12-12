// The leaderboard's cards: the three pasted games, then the dashboard's own games, which are ranked by the week.
// Kept out of the page components on purpose: a server page cannot read values exported from a "use client" file.
import { GAMES, type Game } from "./parse";

export type BoardGame = Game | "stack" | "run" | "rush" | "chess" | "xiangqi";
export const BOARDS: { id: BoardGame; label: string }[] = [...GAMES, { id: "stack", label: "42 Stack" }, { id: "run", label: "Black Hole Run" }, { id: "rush", label: "Moulinette Rush" }, { id: "chess", label: "Chess" }, { id: "xiangqi", label: "Chinese Chess" }];

const WEEKLY_NOTE = "Best score of the week counts. A new week starts Monday 08:00.";
/** The dashboard's own games: where each is played. Stack, Run and Rush boards run Monday 08:00 to Monday 08:00 (GMT+8); chess is all-time ratings. */
export const OWN_GAMES: Partial<Record<BoardGame, { href: string; label: string; note: string }>> = {
  stack: { href: "/stack", label: "42 Stack", note: WEEKLY_NOTE },
  run: { href: "/run", label: "Black Hole Run", note: WEEKLY_NOTE },
  rush: { href: "/rush", label: "Moulinette Rush", note: "Best WPM of the week counts. A new week starts Monday 08:00." },
  chess: { href: "/chess", label: "Chess", note: "Rated games between players count. Under 10 games, a rating is marked ? and listed after the rest." },
  xiangqi: { href: "/xiangqi", label: "Chinese Chess", note: "Rated games between players count. Under 10 games, a rating is marked ? and listed after the rest." },
};
