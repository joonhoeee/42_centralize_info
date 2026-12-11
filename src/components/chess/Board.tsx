"use client";

import { Chess, type Square } from "chess.js";
import { useMemo, useState } from "react";
import { materialOf } from "@/lib/chess/material";
import type { Side } from "@/lib/chess/settings";

/** Text chess symbols, each followed by U+FE0E so phones draw them as text, not emoji. */
export const GLYPHS: Record<string, string> = {
  wK: "♔︎",
  wQ: "♕︎",
  wR: "♖︎",
  wB: "♗︎",
  wN: "♘︎",
  wP: "♙︎",
  bK: "♚︎",
  bQ: "♛︎",
  bR: "♜︎",
  bB: "♝︎",
  bN: "♞︎",
  bP: "♟︎",
};
/**
 * The glyph drawn for a piece. Both sides use the solid shapes (the "black" symbols), and the colour comes
 * from the CSS: fonts draw the outline symbols thin and uneven, the solid ones read clearly at any size.
 */
export function pieceGlyph(type: string): string {
  return GLYPHS["b" + type.toUpperCase()];
}
const NAMES: Record<string, string> = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
const FILES = "abcdefgh";
const PROMOTE = ["q", "r", "b", "n"] as const;

type Props = {
  fen: string;
  /** The side drawn at the bottom. */
  orientation: Side;
  /** Whether the player may move now. They may only move the side to move, and only when it is `orientation`. */
  movable: boolean;
  lastMove: [string, string] | null;
  onMove(uci: string): void;
};

/** The board: tap a piece then a square, or drag it. Legal squares are marked; a pawn reaching the end asks what it becomes. */
export function Board({ fen, orientation, movable, lastMove, onMove }: Props) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [picked, setPicked] = useState<Square | null>(null);
  const [promoting, setPromoting] = useState<{ from: Square; to: Square } | null>(null);
  const turn = chess.turn();
  const canMove = movable && turn === orientation;
  const targets = useMemo(
    () => (picked && canMove ? new Set(chess.moves({ square: picked, verbose: true }).map((m) => m.to)) : new Set<string>()),
    [chess, picked, canMove],
  );
  const checked = chess.inCheck()
    ? chess
        .board()
        .flat()
        .find((p) => p && p.type === "k" && p.color === turn)?.square
    : null;

  const pick = (sq: Square) => {
    const p = chess.get(sq);
    setPicked(canMove && p && p.color === turn ? sq : null);
  };
  const tryMove = (from: Square, to: Square) => {
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return pick(to);
    setPicked(null);
    if (legal.some((m) => m.promotion)) return setPromoting({ from, to });
    onMove(from + to);
  };
  const press = (sq: Square) => {
    if (picked && targets.has(sq)) return tryMove(picked, sq);
    pick(sq);
  };

  const ranks = orientation === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const files = orientation === "w" ? [...FILES] : [...FILES].reverse();

  return (
    <div className="chess-board-wrap">
      <div className="chess-board" role="grid" aria-label="Chess board">
        {ranks.flatMap((rank, r) =>
          files.map((file, f) => {
            const sq = `${file}${rank}` as Square;
            const piece = chess.get(sq);
            const dark = (FILES.indexOf(file) + rank - 1) % 2 === 0;
            const cls = [
              "csq",
              dark ? "dark" : "light",
              sq === checked && "check",
              sq === picked && "picked",
              targets.has(sq) && (piece ? "target capture" : "target"),
              lastMove && (lastMove[0] === sq || lastMove[1] === sq) && "last",
            ]
              .filter(Boolean)
              .join(" ");
            const label = piece ? `${sq}, ${piece.color === "w" ? "white" : "black"} ${NAMES[piece.type]}` : sq;
            return (
              <button
                key={sq}
                type="button"
                className={cls}
                aria-label={label}
                onClick={() => press(sq)}
                onDragOver={(e) => picked && targets.has(sq) && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (picked) tryMove(picked, sq);
                }}
              >
                {piece && (
                  <span
                    className={`piece ${piece.color}`}
                    draggable={canMove && piece.color === turn}
                    onDragStart={() => pick(sq)}
                  >
                    {pieceGlyph(piece.type)}
                  </span>
                )}
                {f === 0 && <span className="coord rank">{rank}</span>}
                {r === 7 && <span className="coord file">{file}</span>}
              </button>
            );
          }),
        )}
      </div>
      {promoting && (
        <div className="chess-promote" role="dialog" aria-label="Promote to">
          {PROMOTE.map((p) => (
            <button
              key={p}
              type="button"
              aria-label={NAMES[p]}
              onClick={() => {
                onMove(promoting.from + promoting.to + p);
                setPromoting(null);
              }}
            >
              <span className={`piece ${turn}`}>{pieceGlyph(p)}</span>
            </button>
          ))}
          <button type="button" className="link" onClick={() => setPromoting(null)}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

/** The pieces `side` has captured, grouped by kind, and "+N" when it is ahead on points. */
export function Captured({ fen, side }: { fen: string; side: Side }) {
  const { captured, advantage } = useMemo(() => materialOf(fen), [fen]);
  const taken = captured[side];
  const lostColor = side === "w" ? "b" : "w";
  const groups = [...new Set(taken)].map((t) => taken.filter((x) => x === t));
  const label = taken.length ? `Captured: ${taken.map((t) => NAMES[t]).join(", ")}` : "Nothing captured";
  return (
    <span className="chess-captured" aria-label={label + (advantage[side] ? `, ahead by ${advantage[side]}` : "")}>
      {groups.map((g) => (
        <span key={g[0]} className="group" aria-hidden="true">
          {g.map((t, i) => (
            <span key={i} className={`piece ${lostColor}`}>
              {pieceGlyph(t)}
            </span>
          ))}
        </span>
      ))}
      {advantage[side] > 0 && <span className="adv">+{advantage[side]}</span>}
    </span>
  );
}

/** Copies the game, as PGN, to the clipboard. `pgn` is only built when pressed. */
export function CopyPgnButton({ pgn }: { pgn(): string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pgn());
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  };
  return (
    <button type="button" onClick={copy} aria-live="polite">
      {state === "copied" ? "Copied!" : state === "failed" ? "Couldn't copy" : "Copy PGN"}
    </button>
  );
}

/** The moves so far in ordinary notation, numbered in pairs. */
export function MoveList({ moves }: { moves: string[] }) {
  const san = useMemo(() => {
    const c = new Chess();
    return moves.map((m) => c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san);
  }, [moves]);
  if (!san.length) return <p className="muted chess-moves">No moves yet.</p>;
  const pairs = [];
  for (let i = 0; i < san.length; i += 2) pairs.push([san[i], san[i + 1]]);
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

/** FEN after a list of UCI moves, and the last move as [from, to]. */
export function positionAfter(moves: string[]): { fen: string; lastMove: [string, string] | null; chess: Chess } {
  const chess = new Chess();
  for (const m of moves) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  const last = moves.at(-1);
  return { fen: chess.fen(), lastMove: last ? [last.slice(0, 2), last.slice(2, 4)] : null, chess };
}
