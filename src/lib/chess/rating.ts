// Elo ratings for games between people. Games against the computer never come here.

export const START_RATING = 1200;
/** Fewer rated games than this: the rating is shown with "?" and listed after everyone else. */
export const PROVISIONAL_UNDER = 10;

export type RatingRow = { login: string; rating: number; games: number; wins: number; draws: number; losses: number };

/** A bigger step for a player's first 20 rated games, so new players find their level quickly. */
export function kFactor(games: number): number {
  return games < 20 ? 40 : 20;
}

/** How much each player's rating moves. `scoreA` is 1 when A won, 0.5 for a draw, 0 when A lost. */
export function eloChange(a: { rating: number; games: number }, b: { rating: number; games: number }, scoreA: 1 | 0.5 | 0): { a: number; b: number } {
  const expectedA = 1 / (1 + 10 ** ((b.rating - a.rating) / 400));
  return {
    a: Math.round(kFactor(a.games) * (scoreA - expectedA)),
    b: Math.round(kFactor(b.games) * (1 - scoreA - (1 - expectedA))),
  };
}
