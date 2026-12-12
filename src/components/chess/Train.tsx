"use client";

import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { createEngine, type Engine } from "@/lib/chess/engine";
import type { Side } from "@/lib/chess/settings";
import { DRILLS, OPENING_LINES, drillState, lineMoves, randomSquare, type Drill, type OpeningLine } from "@/lib/chess/training";
import { Board, positionAfter } from "./Board";
import { loadProgress, saveProgress, type Progress } from "./progress";

type Mode = { kind: "menu" } | { kind: "drill"; drill: Drill } | { kind: "opening"; line: OpeningLine } | { kind: "coords" };

/** Train: endgame drills against the engine, opening lines to practise, and a coordinates drill. */
export function Train({ onBack }: { onBack(): void }) {
  const [mode, setMode] = useState<Mode>({ kind: "menu" });
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => setProgress(loadProgress()), []);
  const menu = () => setMode({ kind: "menu" });

  if (mode.kind === "drill")
    return <DrillGame key={mode.drill.id} drill={mode.drill} onWin={() => setProgress(saveProgress((p) => ({ ...p, drills: { ...p.drills, [mode.drill.id]: true } })))} onBack={menu} />;
  if (mode.kind === "opening")
    return <OpeningTrainer key={mode.line.id} line={mode.line} onLearned={() => setProgress(saveProgress((p) => ({ ...p, openings: { ...p.openings, [mode.line.id]: true } })))} onBack={menu} />;
  if (mode.kind === "coords") return <Coordinates progress={progress} onScore={(side, score) => setProgress(saveProgress((p) => ({ ...p, coords: { ...p.coords, [side]: Math.max(p.coords[side], score) } })))} onBack={menu} />;

  const tick = (done: boolean | undefined) => done && <span className="chess-tick" aria-label="Done">✓</span>;
  return (
    <section className="chess-choice">
      <h1>Train</h1>
      <h2 className="chess-subhead">Endgames</h2>
      <p className="muted">Play the position out against full-strength Stockfish.</p>
      <div className="chess-options chess-train-grid">
        {DRILLS.map((d) => (
          <button key={d.id} type="button" className="chess-level" onClick={() => setMode({ kind: "drill", drill: d })}>
            <b>
              {d.title} {tick(progress?.drills[d.id])}
            </b>
            <span className="muted">{d.blurb}</span>
          </button>
        ))}
      </div>
      <h2 className="chess-subhead">Openings</h2>
      <p className="muted">Learn a main line move by move with the reasons behind each one, then play it from memory.</p>
      <div className="chess-options chess-train-grid">
        {OPENING_LINES.map((l) => (
          <button key={l.id} type="button" className="chess-level" onClick={() => setMode({ kind: "opening", line: l })}>
            <b>
              {l.name} {tick(progress?.openings[l.id])}
            </b>
            <span className="muted">
              As {l.side === "w" ? "White" : "Black"}. {l.blurb}
            </span>
          </button>
        ))}
      </div>
      <h2 className="chess-subhead">Board vision</h2>
      <div className="chess-options chess-train-grid">
        <button type="button" className="chess-level" onClick={() => setMode({ kind: "coords" })}>
          <b>Coordinates</b>
          <span className="muted">
            Click the named square, as many as you can in 30 seconds. Best: {progress?.coords.w ?? 0} as White, {progress?.coords.b ?? 0} as Black.
          </span>
        </button>
      </div>
      <button type="button" className="link" onClick={onBack}>
        ‹ Back
      </button>
    </section>
  );
}

/** An endgame against the engine, judged by the drill's goal. */
function DrillGame({ drill, onWin, onBack }: { drill: Drill; onWin(): void; onBack(): void }) {
  const you = drill.fen.split(" ")[1] as Side;
  const [moves, setMoves] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [engineError, setEngineError] = useState(false);
  const engine = useRef<Engine | null>(null);
  const chess = new Chess(drill.fen);
  for (const m of moves) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  const fen = chess.fen();
  const { state, reason } = drillState(drill, moves);
  const engineToMove = state === "playing" && chess.turn() !== you;
  const last = moves.at(-1);

  useEffect(() => {
    try {
      engine.current = createEngine();
    } catch {
      setEngineError(true);
    }
    return () => engine.current?.quit();
  }, []);

  useEffect(() => {
    if (state === "won") onWin();
    // onWin only matters once, when the drill is won
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  useEffect(() => {
    if (!engineToMove || !engine.current) return;
    let current = true;
    const pause = new Promise((r) => setTimeout(r, 400));
    Promise.all([engine.current.bestMove(fen, "hard"), pause])
      .then(([uci]) => current && uci && setMoves((m) => [...m, uci]))
      .catch(() => current && setEngineError(true));
    return () => {
      current = false;
    };
  }, [engineToMove, fen]);

  const yourMoves = Math.ceil(moves.length / 2);
  const goal = drill.goal === "mate" ? `Checkmate within ${drill.limit} moves.` : drill.goal === "promote" ? `Promote within ${drill.limit} moves and keep the queen.` : `Don't let the pawn promote for ${drill.limit} moves.`;

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        <Board key={attempt} fen={fen} orientation={you} movable={state === "playing" && !engineToMove} lastMove={last ? [last.slice(0, 2), last.slice(2, 4)] : null} onMove={(uci) => setMoves((m) => [...m, uci])} />
      </div>
      <div className="chess-side">
        <h2>Endgame · {drill.title}</h2>
        <p>{goal}</p>
        <p className="chess-puzzle-stats">
          Moves used <b>{yourMoves}</b> of {drill.limit}
        </p>
        <p className={`chess-puzzle-msg ${state === "won" ? "good" : state === "lost" ? "bad" : ""}`} role="status">
          {engineError ? "The engine couldn't start. Try reloading the page." : state !== "playing" ? reason : engineToMove ? "Stockfish is thinking…" : chess.inCheck() ? "Check! Your move." : "Your move."}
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

/** "3." before White's third move, "3..." before Black's. */
const moveNo = (ply: number) => `${Math.floor(ply / 2) + 1}.${ply % 2 ? ".." : ""}`;

/**
 * Practise an opening line. "Show me the moves" names your next move, draws it and says why; "From memory" asks
 * you to recall it (two misses light up the piece, three draw the arrow). The other side plays itself either way.
 */
function OpeningTrainer({ line, onLearned, onBack }: { line: OpeningLine; onLearned(): void; onBack(): void }) {
  const all = lineMoves(line);
  const [guided, setGuided] = useState(true);
  const [ply, setPly] = useState(0);
  const [misses, setMisses] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [wrong, setWrong] = useState(false);
  const done = ply >= all.length;
  const yourTurn = !done && (ply % 2 === 0) === (line.side === "w");
  const { fen, lastMove } = positionAfter(all.slice(0, ply));
  const next = done ? null : line.moves[ply];
  const previous = ply > 0 ? line.moves[ply - 1] : null;
  const showMove = yourTurn && (guided || misses >= 3);

  // The other side's book moves.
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

  const status = done
    ? guided
      ? "Line complete. Now try it from memory."
      : mistakes === 0
        ? "Perfect! You know this line."
        : `Line complete, with ${mistakes} slip${mistakes === 1 ? "" : "s"}. Go again to make it perfect.`
    : wrong
      ? "That's not the book move. Try again."
      : yourTurn
        ? guided
          ? "Your move: play the arrow."
          : misses >= 2
            ? "Hint: move the highlighted piece."
            : "Your move: play the book move from memory."
        : `${line.side === "w" ? "Black" : "White"} is replying…`;

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        <Board
          fen={fen}
          orientation={line.side}
          movable={yourTurn}
          lastMove={lastMove}
          onMove={onMove}
          highlight={yourTurn && (guided || misses >= 2) ? [all[ply].slice(0, 2)] : []}
          arrows={showMove ? [{ from: all[ply].slice(0, 2), to: all[ply].slice(2, 4), kind: "best" }] : []}
        />
      </div>
      <div className="chess-side">
        <h2>
          Opening · {line.name} as {line.side === "w" ? "White" : "Black"}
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
              {moveNo(ply)} {next.san}
            </b>
            <span>{next.note}</span>
          </div>
        )}
        {previous && !(showMove && ply === 0) && (
          <p className="chess-opening-last">
            <b>
              {moveNo(ply - 1)} {previous.san}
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
              <span>{line.moves[i * 2].san}</span>
              {ply > i * 2 + 1 && <span>{line.moves[i * 2 + 1].san}</span>}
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

const COORDS_MS = 30_000;
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** Click the named square: as many as you can in 30 seconds, with the board's letters and numbers hidden. */
function Coordinates({ progress, onScore, onBack }: { progress: Progress | null; onScore(side: Side, score: number): void; onBack(): void }) {
  const [side, setSide] = useState<Side>("w");
  const [phase, setPhase] = useState<"ready" | "running" | "over">("ready");
  const [target, setTarget] = useState("e4");
  const [score, setScore] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const left = Math.max(0, endsAt - now);

  useEffect(() => {
    if (phase !== "running") return;
    const t = window.setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => {
    if (phase === "running" && left === 0) {
      setPhase("over");
      onScore(side, score);
    }
  }, [phase, left, side, score, onScore]);

  const start = () => {
    setScore(0);
    setTarget(randomSquare());
    setEndsAt(Date.now() + COORDS_MS);
    setNow(Date.now());
    setPhase("running");
  };
  const click = (sq: string) => {
    if (phase !== "running") return;
    if (sq === target) {
      setScore((s) => s + 1);
      setTarget(randomSquare(Math.random, sq));
      setWrong(null);
    } else setWrong(sq);
  };
  const best = progress?.coords[side] ?? 0;

  return (
    <section className="card chess-game">
      <div className="chess-board-col chess-coords">
        <Board fen={START_FEN} orientation={side} movable={false} lastMove={null} onMove={() => {}} onSquare={click} coords={false} highlight={wrong ? [wrong] : []} />
        {phase === "running" && (
          <span className="chess-coords-target" aria-live="polite">
            {target}
          </span>
        )}
      </div>
      <div className="chess-side">
        <h2>Coordinates</h2>
        {phase === "running" ? (
          <>
            <p className="chess-sprint-clock">{(left / 1000).toFixed(1)}</p>
            <p className="chess-puzzle-stats">
              Score <b>{score}</b>
            </p>
          </>
        ) : (
          <>
            <p>{phase === "over" ? `You found ${score} square${score === 1 ? "" : "s"}. ${score > best ? "A new best!" : `Best: ${best}.`}` : "Click the square that's named, as fast as you can. The board's letters and numbers are hidden."}</p>
            <fieldset className="chess-seg">
              <legend>Play from</legend>
              {(["w", "b"] as Side[]).map((s) => (
                <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}>
                  {s === "w" ? "White's side" : "Black's side"}
                </button>
              ))}
            </fieldset>
          </>
        )}
        <p className="chess-actions">
          {phase !== "running" && (
            <button type="button" className="primary" onClick={start}>
              {phase === "over" ? "Go again" : "Start"}
            </button>
          )}
          <button type="button" className="link" onClick={onBack}>
            ‹ All training
          </button>
        </p>
      </div>
    </section>
  );
}
