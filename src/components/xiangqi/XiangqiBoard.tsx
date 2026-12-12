"use client";

import { useMemo, useState } from "react";
import { toggleMark } from "@/components/chess/Board";
import type { Side } from "@/lib/chess/settings";
import { CHINESE, PIECE_NAME, wxfLine } from "@/lib/xiangqi/notation";
import { FILES, Game, capturedPieces, inCheck, legalMoves, moveUci, parseFen, squareName, type PieceType } from "@/lib/xiangqi/rules";

export type XqArrow = { from: string; to: string; kind: "best" | "played" | "user" };

type Props = {
  fen: string;
  /** The side drawn at the bottom: "w" is Red. */
  orientation: Side;
  movable: boolean;
  lastMove: [string, string] | null;
  onMove(uci: string): void;
  arrows?: XqArrow[];
  highlight?: string[];
  /** Either side may move (an analysis board), not just the side at the bottom. */
  anySide?: boolean;
  /** Something drawn on one point, e.g. a move's grade. */
  badge?: { square: string; node: React.ReactNode } | null;
};

/** A piece as a disc with its Chinese character. */
export function XqPiece({ type, color }: { type: PieceType; color: Side }) {
  return <span className={`xq-piece ${color === "w" ? "red" : "black"}`}>{CHINESE[type][color === "w" ? 0 : 1]}</span>;
}

/** Board coordinates (0–9 across, 0–10 down) of a point's centre, as seen from `orientation`. */
function centre(sq: string, orientation: Side): [number, number] {
  const f = FILES.indexOf(sq[0]);
  const r = Number(sq.slice(1));
  return orientation === "w" ? [f + 0.5, 10 - r + 0.5] : [8 - f + 0.5, r - 1 + 0.5];
}

/** The lines: files and ranks, the river gap, the two palaces' diagonals. */
function Lines() {
  const v = [];
  for (let f = 0; f < 9; f++) {
    const x = f + 0.5;
    if (f === 0 || f === 8) v.push(<line key={`v${f}`} x1={x} y1={0.5} x2={x} y2={9.5} />);
    else v.push(<line key={`v${f}a`} x1={x} y1={0.5} x2={x} y2={4.5} />, <line key={`v${f}b`} x1={x} y1={5.5} x2={x} y2={9.5} />);
  }
  const h = Array.from({ length: 10 }, (_, r) => <line key={`h${r}`} x1={0.5} y1={r + 0.5} x2={8.5} y2={r + 0.5} />);
  return (
    <svg className="xq-lines" viewBox="0 0 9 10" aria-hidden="true">
      {v}
      {h}
      <line x1={3.5} y1={0.5} x2={5.5} y2={2.5} />
      <line x1={5.5} y1={0.5} x2={3.5} y2={2.5} />
      <line x1={3.5} y1={7.5} x2={5.5} y2={9.5} />
      <line x1={5.5} y1={7.5} x2={3.5} y2={9.5} />
      <text x={2.5} y={5.12} className="xq-river">
        楚 河
      </text>
      <text x={6.5} y={5.12} className="xq-river">
        漢 界
      </text>
    </svg>
  );
}

/**
 * The xiangqi board: pieces sit on the points. Tap a piece then a point, or drag it; legal points are marked.
 * Right-drag draws an arrow, right-click rings a point, a left click clears them.
 */
export function XiangqiBoard({ fen, orientation, movable, lastMove, onMove, arrows = [], highlight = [], anySide = false, badge = null }: Props) {
  const position = useMemo(() => parseFen(fen), [fen]);
  const moves = useMemo(() => legalMoves(position), [position]);
  const [picked, setPicked] = useState<string | null>(null);
  const [stored, setMarks] = useState<{ fen: string; arrows: { from: string; to: string }[]; squares: string[] }>({ fen, arrows: [], squares: [] });
  const marks = stored.fen === fen ? stored : { fen, arrows: [], squares: [] };
  const [markFrom, setMarkFrom] = useState<string | null>(null);
  const turn = position.turn;
  const canMove = movable && (anySide || turn === orientation);
  const targets = useMemo(() => new Set(picked && canMove ? moves.filter((m) => squareName(m.from) === picked).map((m) => squareName(m.to)) : []), [picked, canMove, moves]);
  const checked = inCheck(position) ? squareName(position.board.findIndex((x) => x?.type === "k" && x.color === turn)) : null;

  const pick = (sq: string) => {
    const idx = FILES.indexOf(sq[0]) + (Number(sq.slice(1)) - 1) * 9;
    const p = position.board[idx];
    setPicked(canMove && p && p.color === turn ? sq : null);
  };
  const press = (sq: string) => {
    if (picked && targets.has(sq)) {
      setPicked(null);
      return onMove(picked + sq);
    }
    pick(sq);
  };

  const ranks = orientation === "w" ? [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const files = orientation === "w" ? [...FILES] : [...FILES].reverse();
  const allArrows: XqArrow[] = [...arrows, ...marks.arrows.map((a) => ({ ...a, kind: "user" as const }))];

  return (
    <div className="xq-board-wrap">
      <div className="xq-board" role="grid" aria-label="Xiangqi board" onContextMenu={(e) => e.preventDefault()}>
        <Lines />
        {ranks.flatMap((rank) =>
          files.map((file) => {
            const sq = `${file}${rank}`;
            const piece = position.board[FILES.indexOf(file) + (rank - 1) * 9];
            const cls = [
              "xq-pt",
              sq === picked && "picked",
              targets.has(sq) && (piece ? "target capture" : "target"),
              lastMove && (lastMove[0] === sq || lastMove[1] === sq) && "last",
              sq === checked && "check",
              marks.squares.includes(sq) && "marked",
              highlight.includes(sq) && "hint",
            ]
              .filter(Boolean)
              .join(" ");
            const label = piece ? `${sq}, ${piece.color === "w" ? "red" : "black"} ${PIECE_NAME[piece.type]}` : sq;
            return (
              <button
                key={sq}
                type="button"
                className={cls}
                aria-label={label}
                onClick={() => press(sq)}
                onPointerDown={(e) => {
                  if (e.button === 2) return setMarkFrom(sq);
                  if (e.button === 0 && (marks.arrows.length || marks.squares.length)) setMarks({ fen, arrows: [], squares: [] });
                }}
                onPointerUp={(e) => {
                  if (e.button !== 2 || !markFrom) return;
                  setMarks({ fen, ...toggleMark(marks, markFrom, sq) });
                  setMarkFrom(null);
                }}
                onDragOver={(e) => picked && targets.has(sq) && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (picked && targets.has(sq)) press(sq);
                }}
              >
                {piece && (
                  <span draggable={canMove && piece.color === turn} onDragStart={() => pick(sq)} className="xq-piece-hit">
                    <XqPiece type={piece.type} color={piece.color} />
                  </span>
                )}
                {badge?.square === sq && <span className="csq-badge xq-badge">{badge.node}</span>}
              </button>
            );
          }),
        )}
        {allArrows.length > 0 && (
          <svg className="xq-arrows" viewBox="0 0 9 10" aria-hidden="true">
            {allArrows.map((a) => {
              const [x1, y1] = centre(a.from, orientation);
              const [x2, y2] = centre(a.to, orientation);
              const len = Math.hypot(x2 - x1, y2 - y1) || 1;
              const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
              const [bx, by] = [x2 - ux * 0.42, y2 - uy * 0.42];
              return (
                <g key={a.kind + a.from + a.to} className={`arrow ${a.kind}`}>
                  <line x1={x1} y1={y1} x2={bx} y2={by} strokeWidth={0.17} strokeLinecap="round" />
                  <polygon points={`${x2},${y2} ${bx - uy * 0.2},${by + ux * 0.2} ${bx + uy * 0.2},${by - ux * 0.2}`} />
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}

/** The moves so far in WXF notation, numbered in pairs. */
export function XqMoveList({ moves }: { moves: string[] }) {
  const notes = useMemo(() => {
    const g = new Game(undefined, moves);
    return wxfLine(g.positions, g.moves);
  }, [moves]);
  if (!notes.length) return <p className="muted chess-moves">No moves yet.</p>;
  const pairs = [];
  for (let i = 0; i < notes.length; i += 2) pairs.push([notes[i], notes[i + 1]]);
  return (
    <ol className="chess-moves">
      {pairs.map(([w, b], i) => (
        <li key={i}>
          <span>{w}</span>
          {b && <span>{b}</span>}
        </li>
      ))}
    </ol>
  );
}

/** The pieces `side` has captured, and "+N" when ahead on points. */
export function XqCaptured({ fen, side }: { fen: string; side: Side }) {
  const { captured, advantage } = useMemo(() => capturedPieces(parseFen(fen)), [fen]);
  const taken = captured[side];
  const lost: Side = side === "w" ? "b" : "w";
  return (
    <span className="chess-captured xq-captured" aria-label={taken.length ? `Captured: ${taken.map((t) => PIECE_NAME[t]).join(", ")}` : "Nothing captured"}>
      {taken.map((t, i) => (
        <XqPiece key={i} type={t} color={lost} />
      ))}
      {advantage[side] > 0 && <span className="adv">+{advantage[side]}</span>}
    </span>
  );
}

/** FEN after a list of moves, the last move as [from, to], and the game. */
export function xqPositionAfter(moves: string[]): { fen: string; lastMove: [string, string] | null; game: Game } {
  const game = new Game(undefined, moves);
  const last = game.moves.at(-1);
  return { fen: game.fen(), lastMove: last ? [squareName(last.from), squareName(last.to)] : null, game };
}

export { moveUci };
