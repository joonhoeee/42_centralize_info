// A finished or ongoing game as PGN, the standard text format other chess sites and apps import.
import { Chess } from "chess.js";
import type { Side } from "./settings";

export type PgnResult = "1-0" | "0-1" | "1/2-1/2" | "*";

/** The PGN result for a winner: "1-0", "0-1", a draw (null), or "*" while the game goes on (undefined). */
export function pgnResult(winner: Side | null | undefined): PgnResult {
  if (winner === undefined) return "*";
  return winner === "w" ? "1-0" : winner === "b" ? "0-1" : "1/2-1/2";
}

/** "2026.12.11" for a date, in the format PGN's Date header wants. */
export function pgnDate(d: Date): string {
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

/** The game's UCI moves as PGN, with the given players, event and result. */
export function toPgn(moves: string[], h: { white: string; black: string; event: string; result: PgnResult; date?: Date }): string {
  const chess = new Chess();
  for (const m of moves) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  chess.setHeader("Event", h.event);
  chess.setHeader("Site", "42KL Dashboard");
  chess.setHeader("Date", pgnDate(h.date ?? new Date()));
  chess.setHeader("White", h.white);
  chess.setHeader("Black", h.black);
  chess.setHeader("Result", h.result);
  return chess.pgn();
}

export type ParsedGame = { ok: true; moves: string[]; white: string; black: string } | { ok: false; error: string };

const DEFAULT_FEN = new Chess().fen();

/** A pasted game read into UCI moves and player names, or a message saying what is wrong with it. */
export function parsePgn(text: string): ParsedGame {
  const pgn = text.trim();
  if (!pgn) return { ok: false, error: "Paste a game first." };
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (e) {
    const detail = e instanceof Error ? e.message.replace(/^Invalid move in PGN: /, "a move it doesn't understand: ") : "";
    return { ok: false, error: `Couldn't read that game${detail ? `, ${detail}` : ""}. Check it's a single game in PGN.` };
  }
  const headers = chess.getHeaders();
  if (headers.FEN && headers.FEN !== DEFAULT_FEN) return { ok: false, error: "Games that start from a set-up position can't be reviewed yet." };
  const moves = chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ""));
  if (!moves.length) return { ok: false, error: "That game has no moves to review." };
  const name = (n: string | undefined, fallback: string) => (n && n !== "?" ? n : fallback);
  return { ok: true, moves, white: name(headers.White, "White"), black: name(headers.Black, "Black") };
}
