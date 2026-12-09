// One chess game between two people, from lobby to result, and every change that can happen to it.
// Pure: nothing here reads the clock or the database. `now` is passed in, and each change returns a new record.
import { Chess } from "chess.js";
import { timeControl, type LobbySettings, type Side } from "./settings";

export type Status = "waiting" | "playing" | "over" | "aborted" | "cancelled";
export type EndReason =
  | "checkmate"
  | "resign"
  | "timeout"
  | "stalemate"
  | "repetition"
  | "fifty-moves"
  | "material"
  | "timeout-vs-material"
  | "agreement"
  | "abandoned";
export type Offer = { kind: "draw" | "takeback"; by: Side };

export type GameRecord = {
  id: string;
  code: string | null;
  settings: LobbySettings;
  status: Status;
  creator: string;
  white: string | null;
  black: string | null;
  /** UCI, e.g. "e2e4", "e7e8q". */
  moves: string[];
  /** Time left for each side at `turnStartedAt`; null for a game with no clock. */
  clocks: { w: number; b: number } | null;
  /** The clocks before each move, one per move; empty when there is no clock. Used by takebacks. */
  snapshots: { w: number; b: number }[];
  turnStartedAt: number | null;
  createdAt: number;
  /** login → when that player's page last checked in. */
  seen: Record<string, number>;
  offer: Offer | null;
  result: { winner: Side | null; reason: EndReason; at: number } | null;
  ratingChange: { w: number; b: number } | null;
  version: number;
};

export type Outcome = { ok: true; game: GameRecord } | { ok: false; status: 400 | 403 | 409; message: string };

const FIRST_MOVE_MS = 30_000;
// Generous on purpose: browsers slow timers in tabs hidden for a while to about one a minute.
const LOBBY_EXPIRY_MS = 90_000;
const GONE_MS = 90_000;
const CHECK_IN_EVERY_MS = 5_000;
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const refuse = (status: 400 | 403 | 409, message: string): Outcome => ({ ok: false, status, message });
const done = (game: GameRecord): Outcome => ({ ok: true, game });
const other = (s: Side): Side => (s === "w" ? "b" : "w");
const turnOf = (g: GameRecord): Side => (g.moves.length % 2 ? "b" : "w");
/** The mover's clock only runs once both players have made their first move. */
const counts = (g: GameRecord) => g.clocks !== null && g.moves.length >= 2;

export function newLobby(id: string, creator: string, settings: LobbySettings, code: string | null, now: number): GameRecord {
  return {
    id,
    code,
    settings,
    status: "waiting",
    creator,
    white: null,
    black: null,
    moves: [],
    clocks: null,
    snapshots: [],
    turnStartedAt: null,
    createdAt: now,
    seen: { [creator]: now },
    offer: null,
    result: null,
    ratingChange: null,
    version: 0,
  };
}

export function newCode(rand: () => number): string {
  let code = "";
  for (let i = 0; i < 6; i++) code += CODE_LETTERS[Math.floor(rand() * CODE_LETTERS.length) % CODE_LETTERS.length];
  return code;
}

export function sideOf(g: GameRecord, login: string): Side | null {
  if (g.white === login) return "w";
  if (g.black === login) return "b";
  return null;
}

const loginOf = (g: GameRecord, s: Side) => (s === "w" ? g.white : g.black);

/** The position after every move so far. */
export function position(g: GameRecord): Chess {
  const chess = new Chess();
  for (const uci of g.moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return chess;
}

/** Time left on each clock at `now`, never below zero. */
export function clockAt(g: GameRecord, now: number): { w: number; b: number } | null {
  if (!g.clocks) return null;
  const c = { ...g.clocks };
  if (g.status === "playing" && counts(g) && g.turnStartedAt !== null) {
    const t = turnOf(g);
    c[t] = Math.max(0, c[t] - (now - g.turnStartedAt));
  }
  return c;
}

/** True when `side` has only a king, or a king and one bishop or knight: it can never checkmate. */
export function cannotMate(fen: string, side: Side): boolean {
  const pieces = fen.split(" ")[0].replace(/[^a-zA-Z]/g, "");
  const own = [...pieces].filter((p) => (side === "w" ? p === p.toUpperCase() : p === p.toLowerCase())).map((p) => p.toLowerCase());
  const rest = own.filter((p) => p !== "k");
  return rest.length === 0 || (rest.length === 1 && (rest[0] === "b" || rest[0] === "n"));
}

/** Ends a game in progress, freezing the clocks where they stand. */
function finish(g: GameRecord, winner: Side | null, reason: EndReason, at: number): GameRecord {
  return { ...g, clocks: clockAt(g, at), status: "over", offer: null, result: { winner, reason, at } };
}

/**
 * What time alone has done to a game: an expired lobby, a missed first move, a clock that ran out.
 * Returns `g` itself when nothing applies, so callers can tell nothing changed.
 */
export function settle(g: GameRecord, now: number): GameRecord {
  if (g.status === "waiting") {
    return now - (g.seen[g.creator] ?? g.createdAt) > LOBBY_EXPIRY_MS ? { ...g, status: "cancelled" } : g;
  }
  if (g.status !== "playing" || g.turnStartedAt === null) return g;
  if (g.moves.length < 2) return now - g.turnStartedAt > FIRST_MOVE_MS ? { ...g, status: "aborted", offer: null } : g;
  if (!g.clocks) return g;
  const t = turnOf(g);
  const fellAt = g.turnStartedAt + g.clocks[t];
  if (now < fellAt) return g;
  const ended = finish(g, other(t), "timeout", fellAt);
  if (cannotMate(position(g).fen(), other(t))) return { ...ended, result: { winner: null, reason: "timeout-vs-material", at: fellAt } };
  return ended;
}

/** Notes that a player's page is still open. Only written when the last note is over 5 s old. */
export function checkIn(g: GameRecord, login: string, now: number): GameRecord {
  const isPlayer = login === g.creator || sideOf(g, login) !== null;
  if (!isPlayer || now - (g.seen[login] ?? 0) <= CHECK_IN_EVERY_MS) return g;
  return { ...g, seen: { ...g.seen, [login]: now } };
}

export function join(g: GameRecord, login: string, now: number, rand: () => number): Outcome {
  if (login === g.creator) return refuse(400, "You can't join your own lobby.");
  if (g.status !== "waiting") return refuse(409, "Someone else already joined that lobby.");
  const creatorWhite = g.settings.side === "w" || (g.settings.side === "random" && rand() < 0.5);
  const base = timeControl(g.settings.time).baseMs;
  return done({
    ...g,
    status: "playing",
    white: creatorWhite ? g.creator : login,
    black: creatorWhite ? login : g.creator,
    clocks: g.settings.time === "none" ? null : { w: base, b: base },
    turnStartedAt: now,
    seen: { ...g.seen, [g.creator]: now, [login]: now },
  });
}

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;

export function move(g: GameRecord, login: string, uci: string, seenPly: number, now: number): Outcome {
  const side = sideOf(g, login);
  if (!side) return refuse(403, "You're not playing in this game.");
  if (g.status !== "playing") return refuse(400, "This game is over.");
  if (seenPly !== g.moves.length) return refuse(409, "The game changed. Try again.");
  if (turnOf(g) !== side) return refuse(400, "It's not your turn.");
  const m = UCI.exec(uci);
  if (!m) return refuse(400, "That move isn't possible.");
  const chess = position(g);
  const piece = chess.get(m[1] as Parameters<Chess["get"]>[0]);
  const promoting = piece?.type === "p" && (m[2][1] === "8" || m[2][1] === "1");
  if (promoting !== Boolean(m[3])) return refuse(400, promoting ? "Choose a piece to promote to." : "That move isn't possible.");
  try {
    chess.move({ from: m[1], to: m[2], promotion: m[3] });
  } catch {
    return refuse(400, "That move isn't possible.");
  }
  let clocks = g.clocks;
  if (clocks && counts(g) && g.turnStartedAt !== null) {
    clocks = { ...clocks, [side]: clocks[side] - (now - g.turnStartedAt) + timeControl(g.settings.time).incMs };
  }
  const next: GameRecord = {
    ...g,
    moves: [...g.moves, uci],
    snapshots: g.clocks ? [...g.snapshots, g.clocks] : g.snapshots,
    clocks,
    turnStartedAt: now,
    offer: null,
    seen: { ...g.seen, [login]: now },
  };
  if (chess.isCheckmate()) return done(finish(next, side, "checkmate", now));
  if (chess.isStalemate()) return done(finish(next, null, "stalemate", now));
  if (chess.isInsufficientMaterial()) return done(finish(next, null, "material", now));
  if (chess.isThreefoldRepetition()) return done(finish(next, null, "repetition", now));
  if (chess.isDrawByFiftyMoves()) return done(finish(next, null, "fifty-moves", now));
  return done(next);
}

export function resign(g: GameRecord, login: string, now: number): Outcome {
  const side = sideOf(g, login);
  if (!side) return refuse(403, "You're not playing in this game.");
  if (g.status !== "playing") return refuse(400, "This game is over.");
  return done(finish(g, other(side), "resign", now));
}

export function cancel(g: GameRecord, login: string): Outcome {
  if (login !== g.creator) return refuse(403, "Only the player who made this lobby can cancel it.");
  if (g.status !== "waiting") return refuse(400, "This lobby has already started or closed.");
  return done({ ...g, status: "cancelled" });
}

export function offer(g: GameRecord, login: string, kind: "draw" | "takeback", now: number): Outcome {
  const side = sideOf(g, login);
  if (!side) return refuse(403, "You're not playing in this game.");
  if (g.status !== "playing") return refuse(400, "This game is over.");
  if (g.offer) return refuse(400, "There's already an offer waiting for an answer.");
  if (kind === "takeback") {
    if (!g.settings.takebacks) return refuse(400, "Takebacks are off in this game.");
    const mine = side === "w" ? Math.ceil(g.moves.length / 2) : Math.floor(g.moves.length / 2);
    if (mine === 0) return refuse(400, "You haven't made a move to take back.");
  }
  return done({ ...g, offer: { kind, by: side }, seen: { ...g.seen, [login]: now } });
}

export function answer(g: GameRecord, login: string, accept: boolean, now: number): Outcome {
  const side = sideOf(g, login);
  if (!side) return refuse(403, "You're not playing in this game.");
  if (g.status !== "playing" || !g.offer) return refuse(400, "There's no offer to answer.");
  if (g.offer.by === side) return refuse(403, "Your opponent answers your own offer.");
  if (!accept) return done({ ...g, offer: null });
  if (g.offer.kind === "draw") return done(finish(g, null, "agreement", now));
  const undo = turnOf(g) === g.offer.by ? 2 : 1;
  const keep = g.moves.length - undo;
  return done({
    ...g,
    moves: g.moves.slice(0, keep),
    clocks: g.clocks ? g.snapshots[keep] : null,
    snapshots: g.snapshots.slice(0, keep),
    turnStartedAt: now,
    offer: null,
  });
}

/** A no-clock game whose player to move has been gone for over 90 s: the other player may take the win. */
export function canClaim(g: GameRecord, login: string, now: number): boolean {
  const side = sideOf(g, login);
  if (!side || g.status !== "playing" || g.clocks !== null || g.settings.time !== "none" || turnOf(g) === side) return false;
  const opponent = loginOf(g, other(side))!;
  return now - (g.seen[opponent] ?? 0) > GONE_MS;
}

export function claimAbandoned(g: GameRecord, login: string, now: number): Outcome {
  if (!canClaim(g, login, now)) return refuse(400, "You can claim the win only after your opponent has been gone for 90 seconds.");
  return done(finish(g, sideOf(g, login), "abandoned", now));
}
