"use client";

// What the shared screens (lobbies, live game, history) need to know about the game being played: where its
// API and page live, what the sides are called, and how to draw its board, captures and moves. Chess is the
// default; Chinese chess passes its own kit.
import { createContext, useContext, type ComponentType } from "react";
import type { Side } from "@/lib/chess/settings";
import { pgnResult, toPgn } from "@/lib/chess/pgn";
import { Board, Captured, MoveList, positionAfter } from "./Board";

export type KitBoardProps = { fen: string; orientation: Side; movable: boolean; lastMove: [string, string] | null; onMove(uci: string): void };
export type GameMeta = { event: string; white: string; black: string; winner: Side | null | undefined; date?: Date };

export type GameKit = {
  name: "chess" | "xiangqi";
  /** The page, e.g. "/chess". */
  page: string;
  /** The API root, e.g. "/api/chess". */
  api: string;
  /** "chess" or "Chinese chess", as in "Back to chess". */
  title: string;
  sides: Record<Side, string>;
  position(moves: string[]): { fen: string; lastMove: [string, string] | null; turn: Side; inCheck: boolean };
  Board: ComponentType<KitBoardProps>;
  Captured: ComponentType<{ fen: string; side: Side }>;
  MoveList: ComponentType<{ moves: string[] }>;
  /** The game written out to copy, and what the copy button says. */
  gameText(moves: string[], meta: GameMeta): string;
  copyLabel: string;
};

export const CHESS_KIT: GameKit = {
  name: "chess",
  page: "/chess",
  api: "/api/chess",
  title: "chess",
  sides: { w: "White", b: "Black" },
  position(moves) {
    const { fen, lastMove, chess } = positionAfter(moves);
    return { fen, lastMove, turn: chess.turn(), inCheck: chess.inCheck() };
  },
  Board,
  Captured,
  MoveList,
  gameText: (moves, m) => toPgn(moves, { event: m.event, white: m.white, black: m.black, result: pgnResult(m.winner), date: m.date }),
  copyLabel: "Copy PGN",
};

const KitContext = createContext<GameKit>(CHESS_KIT);
export const KitProvider = KitContext.Provider;
export const useKit = () => useContext(KitContext);
