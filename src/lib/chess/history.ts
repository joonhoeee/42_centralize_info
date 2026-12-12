// A player's finished games, live and against the computer, as one list. Pure: the store hands the rows in.
import { CHESS_RULES, type EndReason, type GameRecord, type GameRules } from "./game";
import { LEVELS, isLevel, type Level } from "./levels";
import { TIME_CONTROLS, type Side } from "./settings";

/** A finished game against the computer, as kept on the server. */
export type ComputerGameRecord = {
  id: string;
  login: string;
  level: Level;
  side: Side;
  moves: string[];
  resigned: boolean;
  endedAt: number;
};

export type HistoryEntry = {
  id: string;
  kind: "live" | "computer";
  white: string;
  black: string;
  you: Side;
  outcome: "win" | "loss" | "draw";
  reason: EndReason;
  endedAt: number;
  moves: string[];
  /** Live games: the time control's label and whether it was rated, with your rating change. */
  time?: string;
  rated?: boolean;
  ratingChange?: number | null;
  /** Computer games: the level played. */
  level?: Level;
};

const MAX_MOVES = 1000;
const ID = /^[A-Za-z0-9-]{8,64}$/;

/** How a computer game ended, from its moves; null while it is still going. */
export function computerResult(
  moves: string[],
  side: Side,
  resigned: boolean,
  rules: GameRules = CHESS_RULES,
): { winner: Side | null; reason: EndReason } | null {
  // Replayed first, even for a resignation, so an illegal move throws.
  const ended = rules.result(moves);
  if (resigned) return { winner: side === "w" ? "b" : "w", reason: "resign" };
  return ended;
}

/**
 * A computer game sent by the page, checked: a sensible id, a real level and side, legal moves, and a game that is
 * actually over. Null for anything else. The moves can't be proved to be the engine's (it runs in the browser),
 * which is fine: these games are unrated and only the player sees them.
 */
export function parseComputerGame(body: unknown, rules: GameRules = CHESS_RULES): Omit<ComputerGameRecord, "login" | "endedAt"> | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (typeof b.id !== "string" || !ID.test(b.id)) return null;
  if (!isLevel(b.level) || (b.side !== "w" && b.side !== "b")) return null;
  if (!Array.isArray(b.moves) || b.moves.length === 0 || b.moves.length > MAX_MOVES) return null;
  if (!b.moves.every((m) => typeof m === "string" && rules.uci.test(m))) return null;
  const moves = b.moves as string[];
  const resigned = b.resigned === true;
  try {
    if (!computerResult(moves, b.side, resigned, rules)) return null;
  } catch {
    return null; // an illegal move
  }
  return { id: b.id, level: b.level, side: b.side, moves, resigned };
}

const outcomeFor = (winner: Side | null, you: Side) => (winner === null ? "draw" : winner === you ? "win" : "loss");

/** A finished live game as `login` sees it; null if it didn't finish or they didn't play in it. */
export function liveEntry(g: GameRecord, login: string): HistoryEntry | null {
  if (g.status !== "over" || !g.result || !g.white || !g.black) return null;
  const you: Side | null = g.white === login ? "w" : g.black === login ? "b" : null;
  if (!you) return null;
  return {
    id: g.id,
    kind: "live",
    white: g.white,
    black: g.black,
    you,
    outcome: outcomeFor(g.result.winner, you),
    reason: g.result.reason,
    endedAt: g.result.at,
    moves: g.moves,
    time: TIME_CONTROLS.find((t) => t.id === g.settings.time)?.label ?? g.settings.time,
    rated: g.settings.rated,
    ratingChange: g.ratingChange?.[you] ?? null,
  };
}

export const computerName = (level: Level) => `Computer (${LEVELS[level].label})`;

export function computerEntry(r: ComputerGameRecord, rules: GameRules = CHESS_RULES): HistoryEntry {
  const result = computerResult(r.moves, r.side, r.resigned, rules) ?? { winner: null, reason: "abandoned" as const };
  return {
    id: r.id,
    kind: "computer",
    white: r.side === "w" ? r.login : computerName(r.level),
    black: r.side === "b" ? r.login : computerName(r.level),
    you: r.side,
    outcome: outcomeFor(result.winner, r.side),
    reason: result.reason,
    endedAt: r.endedAt,
    moves: r.moves,
    level: r.level,
  };
}

/** Both kinds together, newest first. */
export function historyOf(login: string, live: GameRecord[], computer: ComputerGameRecord[], rules: GameRules = CHESS_RULES): HistoryEntry[] {
  return [...live.map((g) => liveEntry(g, login)).filter((e): e is HistoryEntry => e !== null), ...computer.map((r) => computerEntry(r, rules))].sort(
    (a, b) => b.endedAt - a.endedAt,
  );
}

/** Wins, draws and losses in a list of games. */
export function recordOf(games: HistoryEntry[]): { win: number; draw: number; loss: number } {
  const out = { win: 0, draw: 0, loss: 0 };
  for (const g of games) out[g.outcome]++;
  return out;
}
