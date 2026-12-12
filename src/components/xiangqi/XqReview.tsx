"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CopyPgnButton } from "@/components/chess/Board";
import { EngineLines, EvalBar, EvalGraph, GradeIcon, LISTED, MOVE_NO, MoveCard, Summary } from "@/components/chess/GameReview";
import { forWhite, openingOf, type PositionEval } from "@/lib/chess/analysis";
import type { Side } from "@/lib/chess/settings";
import { reviewXqGame, xqFinalEval, xqLine } from "@/lib/xiangqi/analysis";
import { XQ_LIVE_DEPTH, createXqAnalyser, createXqEngine, engineSupported, type XqAnalyser, type XqLines } from "@/lib/xiangqi/engine";
import { toRecord, xqResult } from "@/lib/xiangqi/record";
import { Game } from "@/lib/xiangqi/rules";
import { XiangqiBoard, type XqArrow } from "./XiangqiBoard";
import { xqEndText } from "./XqComputerGame";

/** Every position of the game graded by the engine in turn; the list fills in as answers arrive. */
function useXqEvals(moves: string[]) {
  const [evals, setEvals] = useState<(PositionEval | undefined)[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!engineSupported()) return setFailed(true);
    let current = true;
    const engine = createXqEngine("review");
    (async () => {
      try {
        for (let i = 0; i <= moves.length; i++) {
          const game = new Game(undefined, moves.slice(0, i));
          let e = xqFinalEval(game);
          if (!e) {
            const { best, score, second } = await engine.evaluate(game.fen());
            e = { best, score: forWhite(score ?? 0, game.turn), second: second === null ? null : forWhite(second, game.turn) };
          }
          if (!current) return;
          const found = e;
          setEvals((prev) => {
            const next = [...prev];
            next[i] = found;
            return next;
          });
        }
      } catch {
        if (current) setFailed(true);
      }
    })();
    return () => {
      current = false;
      engine.quit();
    };
  }, [moves]);
  return { evals, failed };
}

/** The engine's live lines for the shown position, restarted whenever it changes. */
function useXqLiveLines(fen: string, over: boolean) {
  const analyser = useRef<XqAnalyser | null>(null);
  const [state, setState] = useState<{ fen: string; lines: XqLines }>({ fen, lines: [] });
  useEffect(() => {
    analyser.current = engineSupported() ? createXqAnalyser() : null;
    return () => analyser.current?.quit();
  }, []);
  useEffect(() => {
    if (over) return analyser.current?.stop();
    analyser.current?.analyse(fen, (lines) => setState({ fen, lines }));
  }, [fen, over]);
  return state.fen === fen ? state.lines : [];
}

const sq = (uci: string) => /^([a-i](?:10|[1-9]))([a-i](?:10|[1-9]))$/.exec(uci)!;

/**
 * A finished Chinese chess game, move by move: grades, the better move as an arrow, the opening and named mates,
 * with the engine's live lines. Move any piece to try a side line.
 */
export function XqReview({ moves, red, black, orientation, onClose }: { moves: string[]; red: string; black: string; orientation: Side; onClose(): void }) {
  const { evals, failed } = useXqEvals(moves);
  const reviews = useMemo(() => reviewXqGame(moves, evals), [moves, evals]);
  const [ply, setPly] = useState(moves.length);
  const [side, setSide] = useState<string[]>([]);
  const [flipped, setFlipped] = useState(false);
  const done = evals.filter(Boolean).length;
  const total = moves.length + 1;
  const exploring = side.length > 0;

  const goTo = (p: number) => {
    setSide([]);
    setPly(Math.max(0, Math.min(moves.length, p)));
  };
  const back = () => (exploring ? setSide((v) => v.slice(0, -1)) : goTo(ply - 1));
  const forward = () => !exploring && goTo(ply + 1);
  const play = (uci: string[]) => {
    if (!exploring && uci.length === 1 && moves[ply] === uci[0]) return goTo(ply + 1);
    setSide((v) => [...v, ...uci]);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const act = { ArrowLeft: back, ArrowRight: forward, Home: () => goTo(0), End: () => goTo(moves.length) }[e.key];
      if (!act) return;
      e.preventDefault();
      act();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const baseFen = useMemo(() => new Game(undefined, moves.slice(0, ply)).fen(), [moves, ply]);
  const game = useMemo(() => new Game(undefined, [...moves.slice(0, ply), ...side]), [moves, ply, side]);
  const fen = game.fen();
  const end = game.end();
  const over = Boolean(end);
  const lines = useXqLiveLines(fen, over);
  const final = xqFinalEval(game);
  const score = final ? final.score : lines[0] ? forWhite(lines[0].score, game.turn) : !exploring ? evals[ply]?.score : undefined;
  const last = exploring ? side.at(-1) : moves[ply - 1];
  const lastMove: [string, string] | null = last ? [sq(last)[1], sq(last)[2]] : null;

  const shown = !exploring && ply > 0 ? reviews[ply - 1] : null;
  const top = lines[0];
  const arrows: XqArrow[] = shown?.better
    ? [
        { from: sq(shown.uci)[1], to: sq(shown.uci)[2], kind: "played" },
        { from: sq(shown.better.uci)[1], to: sq(shown.better.uci)[2], kind: "best" },
      ]
    : top && !over
      ? [{ from: sq(top.move)[1], to: sq(top.move)[2], kind: "best" }]
      : [];
  const opening = openingOf(reviews);
  const shownSide: Side = flipped ? (orientation === "w" ? "b" : "w") : orientation;
  const result = new Game(undefined, moves).end();

  return (
    <section className="card chess-game chess-review xq-review">
      <div className="chess-board-col">
        <EvalGraph evals={evals} total={total} ply={ply} reviews={reviews} onPick={goTo} />
        <div className="chess-review-boardrow">
          <EvalBar score={score} bottom={shownSide} />
          <XiangqiBoard
            fen={fen}
            orientation={shownSide}
            movable={!over}
            anySide
            lastMove={lastMove}
            onMove={(uci) => play([uci])}
            arrows={arrows}
            badge={shown?.grade ? { square: sq(shown.uci)[2], node: <GradeIcon grade={shown.grade} /> } : null}
          />
        </div>
        <p className="chess-review-nav">
          <button type="button" aria-label="First move" onClick={() => goTo(0)} disabled={ply === 0 && !exploring}>
            ⏮
          </button>
          <button type="button" aria-label="Previous move" onClick={back} disabled={ply === 0 && !exploring}>
            ◀
          </button>
          <button type="button" aria-label="Next move" onClick={forward} disabled={exploring || ply === moves.length}>
            ▶
          </button>
          <button type="button" aria-label="Last move" onClick={() => goTo(moves.length)} disabled={ply === moves.length && !exploring}>
            ⏭
          </button>
          <button type="button" aria-label="Flip board" title="Flip board" onClick={() => setFlipped((f) => !f)}>
            ⇅
          </button>
        </p>
      </div>
      <div className="chess-side">
        <h2>Game review</h2>
        {opening && <p className="chess-review-opening">{opening}</p>}
        {result && <p className="muted">{xqEndText(result, null)}</p>}
        <p className="muted" role="status">
          {failed
            ? "The engine can't run here, so moves can't be graded. Try reloading the page, or use Chrome, Edge or Firefox. You can still step through the game."
            : done < total
              ? `Grading moves… ${done} of ${total} positions`
              : "Move any piece to try your own line. Use ← → to step through."}
        </p>
        {!failed && <EngineLines fen={fen} lines={lines} over={over} onPlay={play} line={xqLine} maxDepth={XQ_LIVE_DEPTH} />}
        {exploring ? (
          <div className="chess-review-card">
            <p>
              <b>Your line</b> from move {Math.floor(ply / 2) + 1}{" "}
              <button type="button" className="link" onClick={() => setSide([])}>
                Back to the game
              </button>
            </p>
            <p className="chess-review-line">
              {xqLine(baseFen, side, Infinity).map((m, i) => (
                <span key={i}>
                  {m.no && <span className="no">{m.no}</span>}
                  {m.san}{" "}
                </span>
              ))}
            </p>
            {end && <p className="muted">{xqEndText(end, null)}</p>}
          </div>
        ) : (
          <MoveCard review={shown} unit="soldiers" />
        )}
        <Summary reviews={reviews} white={red} black={black} dot=" xq" />
        <ol className="chess-review-moves">
          {reviews.map((r) => (
            <li key={r.ply} className={r.side}>
              <button type="button" aria-current={r.ply === ply && !exploring ? "true" : undefined} onClick={() => goTo(r.ply)}>
                <span className="no">{MOVE_NO(r)}</span>
                <span className="san">{r.san}</span>
                {r.grade && LISTED.includes(r.grade) && <GradeIcon grade={r.grade} />}
              </button>
            </li>
          ))}
        </ol>
        <p className="chess-actions">
          <CopyPgnButton label="Copy game" pgn={() => toRecord(moves, { event: "Game", red, black, result: xqResult(result ? result.winner : undefined) })} />
          <button type="button" className="primary" onClick={onClose}>
            Back
          </button>
        </p>
      </div>
    </section>
  );
}
