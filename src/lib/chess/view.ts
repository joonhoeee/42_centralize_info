// What one player's page is sent about a game: no private code unless it is theirs, clocks as of now.
import { canClaim, clockAt, sideOf, type GameRecord, type Offer, type Status } from "./game";
import { PROVISIONAL_UNDER, START_RATING, type RatingRow } from "./rating";
import type { LobbySettings, Side } from "./settings";

export type PlayerView = { login: string; rating: number; provisional: boolean };
export type GameView = {
  id: string;
  status: Status;
  settings: LobbySettings;
  you: Side | null;
  /** The private lobby's code, for its creator only. */
  code: string | null;
  creator: PlayerView;
  white: PlayerView | null;
  black: PlayerView | null;
  moves: string[];
  clocks: { w: number; b: number } | null;
  serverNow: number;
  offer: Offer | null;
  canClaim: boolean;
  result: GameRecord["result"];
  ratingChange: { w: number; b: number } | null;
  /** Goes up with every stored change, so a page can drop an answer older than the one it shows. */
  version: number;
};

export function playerView(login: string, ratings: RatingRow[]): PlayerView {
  const r = ratings.find((x) => x.login === login);
  return { login, rating: r?.rating ?? START_RATING, provisional: (r?.games ?? 0) < PROVISIONAL_UNDER };
}

export function viewFor(g: GameRecord, login: string, ratings: RatingRow[], now: number): GameView {
  return {
    id: g.id,
    status: g.status,
    settings: g.settings,
    you: sideOf(g, login),
    code: login === g.creator ? g.code : null,
    creator: playerView(g.creator, ratings),
    white: g.white ? playerView(g.white, ratings) : null,
    black: g.black ? playerView(g.black, ratings) : null,
    moves: g.moves,
    clocks: clockAt(g, now),
    serverNow: now,
    offer: g.offer,
    canClaim: canClaim(g, login, now),
    result: g.result,
    ratingChange: g.ratingChange,
    version: g.version,
  };
}
