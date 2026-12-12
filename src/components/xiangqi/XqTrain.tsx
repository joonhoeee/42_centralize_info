"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { loadProgress, saveProgress, type Progress } from "@/components/chess/progress";
import { createXqEngine, engineSupported, type XqEngine } from "@/lib/xiangqi/engine";
import { wxfLine } from "@/lib/xiangqi/notation";
import { Game } from "@/lib/xiangqi/rules";
import { XQ_DRILLS, XQ_OPENING_LINES, xqDrillState, xqLineMoves, type XqDrill, type XqOpeningLine } from "@/lib/xiangqi/training";
import { XiangqiBoard } from "./XiangqiBoard";
import { XQ_PROGRESS } from "./XqLearn";

type Mode = { kind: "menu" } | { kind: "drill"; drill: XqDrill } | { kind: "opening"; line: XqOpeningLine };
const sq = (uci: string) => /^([a-i](?:10|[1-9]))([a-i](?:10|[1-9]))$/.exec(uci)!;
const sideName = { w: "Red", b: "Black" } as const;

/** Train for Chinese chess: endgames against the engine and opening lines. */
export function XqTrain({ onBack }: { onBack(): void }) {
  const [mode, setMode] = useState<Mode>({ kind: "menu" });
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => setProgress(loadProgress(XQ_PROGRESS)), []);
  const menu = () => setMode({ kind: "menu" });
  const save = (change: (p: Progress) => Progress) => setProgress(saveProgress(change, XQ_PROGRESS));

  if (mode.kind === "drill") return <DrillGame key={mode.drill.id} drill={mode.drill} onWin={() => save((p) => ({ ...p, drills: { ...p.drills, [mode.drill.id]: true } }))} onBack={menu} />;
  if (mode.kind === "opening")
    return <OpeningTrainer key={mode.line.id} line={mode.line} onLearned={() => save((p) => ({ ...p, openings: { ...p.openings, [mode.line.id]: true } }))} onBack={menu} />;

  const tick = (done: boolean | undefined) => done && <span className="chess-tick" aria-label="Done">✓</span>;
  return (
    <section className="chess-choice">
      <h1>Train</h1>
      <h2 className="chess-subhead">Openings</h2>
      <p className="muted">Learn a line move by move with the reasons behind each one, then play it from memory.</p>
      <div className="chess-options chess-train-grid">
        {XQ_OPENING_LINES.map((l) => (
          <button key={l.id} type="button" className="chess-level" onClick={() => setMode({ kind: "opening", line: l })}>
            <b>
              {l.name} {tick(progress?.openings[l.id])}
            </b>
            <span className="muted">
              As {sideName[l.side]}. {l.blurb}
            </span>
          </button>
        ))}
      </div>
      <h2 className="chess-subhead">Endgames</h2>
      <p className="muted">Win the position against full-strength Fairy-Stockfish.</p>
      <div className="chess-options chess-train-grid">
        {XQ_DRILLS.map((d) => (
          <button key={d.id} type="button" className="chess-level" onClick={() => setMode({ kind: "drill", drill: d })}>
            <b>
              {d.title} {tick(progress?.drills[d.id])}
            </b>
            <span className="muted">{d.blurb}</span>
          </button>
        ))}
      </div>
      <button type="button" className="link" onClick={onBack}>
        ‹ Back
      </button>
    </section>
  );
}

/** An endgame against the engine: win within the drill's move limit. */
function DrillGame({ drill, onWin, onBack }: { drill: XqDrill; onWin(): void; onBack(): void }) {
  const [moves, setMoves] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [engineError, setEngineError] = useState<string | null>(null);
  const engine = useRef<XqEngine | null>(null);
  const game = new Game(drill.fen, moves);
  const you = new Game(drill.fen).turn;
  const fen = game.fen();
  const { state, reason } = xqDrillState(drill, moves);
  const engineToMove = state === "playing" && game.turn !== you;
  const last = moves.at(-1);

  useEffect(() => {
    if (!engineSupported()) return setEngineError("The engine can't run here. Try reloading the page, or use Chrome, Edge or Firefox.");
    engine.current = createXqEngine();
    return () => engine.current?.quit();
  }, []);

  useEffect(() => {
    if (state === "won") onWin();
    // reported once, when the drill is won
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  useEffect(() => {
    if (!engineToMove || !engine.current) return;
    let current = true;
    const pause = new Promise((r) => setTimeout(r, 400));
    Promise.all([engine.current.bestMove(fen, "hard"), pause])
      .then(([uci]) => current && uci && setMoves((m) => [...m, uci]))
      .catch(() => current && setEngineError("The engine stopped. Try reloading the page."));
    return () => {
      current = false;
    };
  }, [engineToMove, fen]);

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        <XiangqiBoard key={attempt} fen={fen} orientation={you} movable={state === "playing" && !engineToMove} lastMove={last ? [sq(last)[1], sq(last)[2]] : null} onMove={(uci) => setMoves((m) => [...m, uci])} />
      </div>
      <div className="chess-side">
        <h2>Endgame · {drill.title}</h2>
        <p>Win within {drill.limit} moves: checkmate, or leave the general with no move.</p>
        <p className="chess-puzzle-stats">
          Moves used <b>{Math.ceil(moves.length / 2)}</b> of {drill.limit}
        </p>
        <p className={`chess-puzzle-msg ${state === "won" ? "good" : state === "lost" ? "bad" : ""}`} role="status">
          {engineError ?? (state !== "playing" ? reason : engineToMove ? "Fairy-Stockfish is thinking…" : game.inCheck() ? "Check! Your move." : "Your move.")}
        </p>
        <p className="chess-actions">
          <button
            type="button"
            className={state !== "playing" ? "primary" : undefined}
            onClick={() => {
              setMoves([]);
              setAttempt((a) => a + 1);
            }}
          >
            {state === "playing" ? "Restart" : "Try again"}
          </button>
          <button type="button" className="link" onClick={onBack}>
            ‹ All training
          </button>
        </p>
      </div>
    </section>
  );
}

const moveNo = (ply: number) => `${Math.floor(ply / 2) + 1}.${ply % 2 ? ".." : ""}`;

/**
 * Practise an opening line. "Show me the moves" names your next move, draws it and says why; "From memory" asks
 * you to recall it (two misses light up the piece, three draw the arrow). The other side plays itself.
 */
function OpeningTrainer({ line, onLearned, onBack }: { line: XqOpeningLine; onLearned(): void; onBack(): void }) {
  const all = useMemo(() => xqLineMoves(line), [line]);
  const notation = useMemo(() => {
    const g = new Game(undefined, all);
    return wxfLine(g.positions, g.moves);
  }, [all]);
  const [guided, setGuided] = useState(true);
  const [ply, setPly] = useState(0);
  const [misses, setMisses] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [wrong, setWrong] = useState(false);
  const done = ply >= all.length;
  const yourTurn = !done && (ply % 2 === 0) === (line.side === "w");
  const fen = new Game(undefined, all.slice(0, ply)).fen();
  const lastUci = ply > 0 ? all[ply - 1] : null;
  const next = done ? null : line.moves[ply];
  const previous = ply > 0 ? line.moves[ply - 1] : null;
  const showMove = yourTurn && (guided || misses >= 3);

  useEffect(() => {
    if (done || yourTurn) return;
    const t = window.setTimeout(() => setPly((p) => p + 1), ply === 0 ? 600 : 700);
    return () => clearTimeout(t);
  }, [ply, done, yourTurn]);

  useEffect(() => {
    if (done && !guided && mistakes === 0) onLearned();
    // reported once, when a line is finished from memory without a slip
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const onMove = (uci: string) => {
    if (!yourTurn) return;
    if (uci === all[ply]) {
      setMisses(0);
      setWrong(false);
      return setPly(ply + 1);
    }
    if (misses === 0) setMistakes((n) => n + 1);
    setMisses((n) => n + 1);
    setWrong(true);
  };

  const restart = (asGuided = guided) => {
    setGuided(asGuided);
    setPly(0);
    setMisses(0);
    setMistakes(0);
    setWrong(false);
  };

  const other = sideName[line.side === "w" ? "b" : "w"];
  const status = done
    ? guided
      ? "Line complete. Now try it from memory."
      : mistakes === 0
        ? "Perfect! You know this line."
        : `Line complete, with ${mistakes} slip${mistakes === 1 ? "" : "s"}. Go again to make it perfect.`
    : wrong
      ? "That's not the line's move. Try again."
      : yourTurn
        ? guided
          ? "Your move: play the arrow."
          : misses >= 2
            ? "Hint: move the highlighted piece."
            : "Your move: play the line from memory."
        : `${other} is replying…`;

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        <XiangqiBoard
          fen={fen}
          orientation={line.side}
          movable={yourTurn}
          lastMove={lastUci ? [sq(lastUci)[1], sq(lastUci)[2]] : null}
          onMove={onMove}
          highlight={yourTurn && (guided || misses >= 2) ? [sq(all[ply])[1]] : []}
          arrows={showMove ? [{ from: sq(all[ply])[1], to: sq(all[ply])[2], kind: "best" }] : []}
        />
      </div>
      <div className="chess-side">
        <h2>
          Opening · {line.name} as {sideName[line.side]}
        </h2>
        <p className="chess-opening-about">{line.about}</p>
        <fieldset className="chess-seg">
          <legend>Mode</legend>
          <button type="button" aria-pressed={guided} onClick={() => restart(true)}>
            Show me the moves
          </button>
          <button type="button" aria-pressed={!guided} onClick={() => restart(false)}>
            From memory
          </button>
        </fieldset>
        {showMove && next && (
          <div className="chess-opening-next">
            <span className="muted">Your next move</span>
            <b>
              {moveNo(ply)} {notation[ply]}
            </b>
            <span>{next.note}</span>
          </div>
        )}
        {previous && !(showMove && ply === 0) && (
          <p className="chess-opening-last">
            <b>
              {moveNo(ply - 1)} {notation[ply - 1]}
            </b>{" "}
            {previous.note}
          </p>
        )}
        <p className={`chess-puzzle-msg ${wrong ? "bad" : done ? "good" : ""}`} role="status">
          {status}
        </p>
        <ol className="chess-moves">
          {Array.from({ length: Math.ceil(ply / 2) }, (_, i) => (
            <li key={i}>
              <span>{notation[i * 2]}</span>
              {ply > i * 2 + 1 && <span>{notation[i * 2 + 1]}</span>}
            </li>
          ))}
        </ol>
        <p className="chess-puzzle-stats">
          Move {Math.min(ply, all.length)} of {all.length}
        </p>
        <p className="chess-actions">
          {done && guided && (
            <button type="button" className="primary" onClick={() => restart(false)}>
              Try from memory
            </button>
          )}
          <button type="button" className={done && !guided ? "primary" : undefined} onClick={() => restart()}>
            {done ? "Go again" : "Restart"}
          </button>
          <button type="button" className="link" onClick={onBack}>
            ‹ All training
          </button>
        </p>
      </div>
    </section>
  );
}
