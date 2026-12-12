"use client";

import { useEffect, useMemo, useState } from "react";
import { CopyPgnButton } from "@/components/chess/Board";
import type { Side } from "@/lib/chess/settings";
import { wxfLine } from "@/lib/xiangqi/notation";
import { toRecord, xqResult } from "@/lib/xiangqi/record";
import { Game, inCheck, squareName, toFen } from "@/lib/xiangqi/rules";
import { XiangqiBoard, XqCaptured } from "./XiangqiBoard";
import { xqEndText } from "./XqComputerGame";

/** Step through a finished (or pasted) game, move by move. Arrow keys work too. */
export function XqReplay({ moves, red, black, orientation, onClose }: { moves: string[]; red: string; black: string; orientation: Side; onClose(): void }) {
  const game = useMemo(() => new Game(undefined, moves), [moves]);
  const notes = useMemo(() => wxfLine(game.positions, game.moves), [game]);
  const [ply, setPly] = useState(moves.length);
  const [flip, setFlip] = useState(false);
  const side: Side = flip ? (orientation === "w" ? "b" : "w") : orientation;
  const go = (n: number) => setPly(Math.max(0, Math.min(moves.length, n)));

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowLeft") setPly((p) => Math.max(0, p - 1));
      else if (e.key === "ArrowRight") setPly((p) => Math.min(moves.length, p + 1));
      else if (e.key === "Home") setPly(0);
      else if (e.key === "End") setPly(moves.length);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [moves.length]);

  const position = game.positions[ply];
  const fen = toFen(position);
  const last = ply > 0 ? game.moves[ply - 1] : null;
  const end = game.end();
  const name = (s: Side) => (s === "w" ? red : black);
  const pairs = [];
  for (let i = 0; i < notes.length; i += 2) pairs.push(i);

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        <div className="chess-player">
          <span className={`chess-dot xq ${side === "w" ? "b" : "w"}`} aria-hidden />
          <span className="chess-name">{name(side === "w" ? "b" : "w")}</span>
          <XqCaptured fen={fen} side={side === "w" ? "b" : "w"} />
        </div>
        <XiangqiBoard fen={fen} orientation={side} movable={false} lastMove={last ? [squareName(last.from), squareName(last.to)] : null} onMove={() => {}} />
        <div className="chess-player">
          <span className={`chess-dot xq ${side}`} aria-hidden />
          <span className="chess-name">{name(side)}</span>
          <XqCaptured fen={fen} side={side} />
        </div>
      </div>
      <div className="chess-side">
        <h2>
          {red} vs {black}
        </h2>
        <p className="muted" role="status">
          {ply === 0 ? "Start position." : `Move ${Math.ceil(ply / 2)}${ply % 2 ? "" : "…"}: ${notes[ply - 1]}`}
          {ply === moves.length && end ? ` ${xqEndText(end, null)}` : ""}
          {ply < moves.length && inCheck(position) ? " Check." : ""}
        </p>
        <p className="chess-actions xq-steps">
          <button type="button" onClick={() => go(0)} aria-label="First move">
            ⏮
          </button>
          <button type="button" onClick={() => go(ply - 1)} aria-label="Previous move">
            ◀
          </button>
          <button type="button" onClick={() => go(ply + 1)} aria-label="Next move">
            ▶
          </button>
          <button type="button" onClick={() => go(moves.length)} aria-label="Last move">
            ⏭
          </button>
          <button type="button" onClick={() => setFlip((f) => !f)}>
            Flip
          </button>
        </p>
        <ol className="chess-moves xq-replay-moves">
          {pairs.map((i) => (
            <li key={i}>
              {[i, i + 1].map(
                (j) =>
                  notes[j] && (
                    <button key={j} type="button" className={`link${ply === j + 1 ? " current" : ""}`} aria-current={ply === j + 1} onClick={() => go(j + 1)}>
                      {notes[j]}
                    </button>
                  ),
              )}
            </li>
          ))}
        </ol>
        <p className="muted">Engine review for Chinese chess is coming next; for now, step through the moves.</p>
        <p className="chess-actions">
          <CopyPgnButton label="Copy game" pgn={() => toRecord(moves, { event: "Game", red, black, result: xqResult(end ? end.winner : undefined) })} />
          <button type="button" className="primary" onClick={onClose}>
            Back
          </button>
        </p>
      </div>
    </section>
  );
}
