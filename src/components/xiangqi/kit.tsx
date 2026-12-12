"use client";

import type { GameKit } from "@/components/chess/kit";
import type { PuzzleKit } from "@/components/chess/Puzzles";
import { XQ_PUZZLE_THEMES, loadXqPuzzles, xqCheckMove, xqPuzzleFen, xqSolverSide } from "@/lib/xiangqi/puzzles";
import { toRecord, xqResult } from "@/lib/xiangqi/record";
import { XiangqiBoard, XqCaptured, XqMoveList, xqPositionAfter } from "./XiangqiBoard";

/** Chinese chess for the shared lobby, live game and history screens. */
export const XIANGQI_KIT: GameKit = {
  name: "xiangqi",
  page: "/xiangqi",
  api: "/api/xiangqi",
  title: "Chinese chess",
  sides: { w: "Red", b: "Black" },
  position(moves) {
    const { fen, lastMove, game } = xqPositionAfter(moves);
    return { fen, lastMove, turn: game.turn, inCheck: game.inCheck() };
  },
  Board: XiangqiBoard,
  Captured: XqCaptured,
  MoveList: XqMoveList,
  gameText: (moves, m) => toRecord(moves, { event: m.event, red: m.white, black: m.black, result: xqResult(m.winner), date: m.date }),
  copyLabel: "Copy game",
};

const squares = (uci: string) => /^([a-i](?:10|[1-9]))([a-i](?:10|[1-9]))$/.exec(uci)!;

/** Chinese chess for the shared puzzle screens. */
export const XIANGQI_PUZZLES: PuzzleKit = {
  api: "/api/xiangqi/puzzles",
  themes: XQ_PUZZLE_THEMES,
  load: loadXqPuzzles,
  check: xqCheckMove,
  fenAt: xqPuzzleFen,
  solver: xqSolverSide,
  from: (uci) => squares(uci)[1],
  lastMove: (uci) => [squares(uci)[1], squares(uci)[2]],
  Board: XiangqiBoard,
  sides: { w: "Red", b: "Black" },
  note: "These puzzles were found by Fairy-Stockfish in computer games, and every step has only one good move. Their ratings are estimates.",
};
