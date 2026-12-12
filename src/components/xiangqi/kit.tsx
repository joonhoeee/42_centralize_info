"use client";

import type { GameKit } from "@/components/chess/kit";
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
