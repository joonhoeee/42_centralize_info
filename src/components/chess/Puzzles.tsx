"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import type { PuzzleAnswer, PuzzleStats } from "@/app/api/chess/puzzles/route";
import { PUZZLE_START_RATING, PUZZLE_THEMES, checkMove, loadPuzzles, pickPuzzle, puzzleFen, solverSide, sprintRating, type MoveCheck, type Puzzle } from "@/lib/chess/puzzles";
import type { Side } from "@/lib/chess/settings";
import { Board } from "./Board";
import type { KitBoardProps } from "./kit";

/** What the puzzle screens need to know about the game: chess by default, Chinese chess passes its own. */
export type PuzzleKit = {
  api: string;
  themes: { id: string; label: string }[];
  load(): Promise<Puzzle[]>;
  check(p: Puzzle, ply: number, uci: string): MoveCheck;
  fenAt(p: Puzzle, ply: number): string;
  solver(p: Puzzle): Side;
  /** The square a move starts from, for the hint. */
  from(uci: string): string;
  lastMove(uci: string): [string, string];
  Board: ComponentType<KitBoardProps & { highlight?: string[] }>;
  sides: Record<Side, string>;
  /** A note under the menu, e.g. where the puzzles come from. */
  note?: string;
};

export const CHESS_PUZZLES: PuzzleKit = {
  api: "/api/chess/puzzles",
  themes: PUZZLE_THEMES,
  load: loadPuzzles,
  check: checkMove,
  fenAt: puzzleFen,
  solver: solverSide,
  from: (uci) => uci.slice(0, 2),
  lastMove: (uci) => [uci.slice(0, 2), uci.slice(2, 4)],
  Board,
  sides: { w: "White", b: "Black" },
};

const PuzzleContext = createContext<PuzzleKit>(CHESS_PUZZLES);
const usePuzzleKit = () => useContext(PuzzleContext);

const REPLY_MS = 450;
const SPRINT_MS = 180_000;
const SPRINT_STRIKES = 3;

type Outcome = { solved: boolean };

/**
 * One puzzle on the board. The opponent's first move plays itself, then the solver finds the rest; replies come
 * automatically. A wrong move, a hint or showing the solution means it doesn't count as solved.
 * `strict`: a wrong move ends the puzzle at once (sprint).
 */
export function PuzzleBoard({ puzzle, strict = false, onDone }: { puzzle: Puzzle; strict?: boolean; onDone(o: Outcome): void }) {
  const kit = usePuzzleKit();
  const { Board } = kit;
  const [ply, setPly] = useState(0);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<{ text: string; kind: "good" | "bad" | "info" } | null>(null);
  const [hint, setHint] = useState<string[]>([]);
  const timers = useRef<number[]>([]);
  const side = kit.solver(puzzle);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  useEffect(() => {
    later(() => setPly(1), 600);
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const finish = (solved: boolean) => {
    setDone(true);
    onDone({ solved });
  };

  const onMove = (uci: string) => {
    if (done || ply % 2 === 0) return;
    const result = kit.check(puzzle, ply, uci);
    setHint([]);
    if (result === "wrong") {
      setFailed(true);
      setMessage({ text: "That's not it. Try again.", kind: "bad" });
      if (strict) finish(false);
      return;
    }
    if (result === "solved") {
      setPly(puzzle.moves.length);
      setMessage({ text: failed ? "Solved, with some help." : "Solved!", kind: "good" });
      return finish(!failed);
    }
    setPly(ply + 1);
    setMessage({ text: "Good move! Keep going.", kind: "good" });
    later(() => setPly(ply + 2), REPLY_MS);
  };

  const showHint = () => {
    setFailed(true);
    setHint([kit.from(puzzle.moves[ply])]);
    setMessage({ text: "Move the highlighted piece.", kind: "info" });
  };
  const showSolution = () => {
    setFailed(true);
    setDone(true);
    setMessage({ text: "Here's the solution.", kind: "info" });
    puzzle.moves.slice(ply).forEach((_, i) => later(() => setPly(ply + i + 1), (i + 1) * 600));
    later(() => onDone({ solved: false }), (puzzle.moves.length - ply) * 600);
  };

  const fen = kit.fenAt(puzzle, ply);
  const last = ply > 0 ? puzzle.moves[ply - 1] : null;
  const yourTurn = !done && ply % 2 === 1;

  return (
    <div className="chess-puzzle">
      <Board
        fen={fen}
        orientation={side}
        movable={yourTurn}
        lastMove={last ? kit.lastMove(last) : null}
        onMove={onMove}
        highlight={hint}
      />
      <p className={`chess-puzzle-msg ${message?.kind ?? ""}`} role="status">
        {message?.text ?? (ply === 0 ? "Watch your opponent's move…" : `${kit.sides[side]} to play. Find the best move.`)}
      </p>
      {!strict && !done && ply > 0 && (
        <p className="chess-actions">
          <button type="button" onClick={showHint} disabled={!yourTurn}>
            Hint
          </button>
          <button type="button" onClick={showSolution} disabled={!yourTurn}>
            Show solution
          </button>
        </p>
      )}
    </div>
  );
}

/** Your puzzle stats from the server, and a way to send results. */
function usePuzzleStats(api: string) {
  const [stats, setStats] = useState<PuzzleStats | null>(null);
  useEffect(() => {
    fetch(api, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setStats(s ?? { rating: PUZZLE_START_RATING, attempts: 0, solved: 0, bestSprint: 0, seen: [] }))
      .catch(() => setStats({ rating: PUZZLE_START_RATING, attempts: 0, solved: 0, bestSprint: 0, seen: [] }));
  }, [api]);
  const send = useCallback(async (body: object): Promise<PuzzleAnswer | null> => {
    try {
      const res = await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) return null;
      const answer = (await res.json()) as PuzzleAnswer;
      setStats(answer);
      return answer;
    } catch {
      return null;
    }
  }, [api]);
  return { stats, send };
}

type Mode = { kind: "menu" } | { kind: "rated" } | { kind: "theme"; theme: string } | { kind: "sprint" };

/** Puzzles: rated (your puzzle rating moves), practice by theme, or a three-minute sprint. */
export function Puzzles({ onBack, kit = CHESS_PUZZLES }: { onBack(): void; kit?: PuzzleKit }) {
  return (
    <PuzzleContext.Provider value={kit}>
      <PuzzlesMenu onBack={onBack} />
    </PuzzleContext.Provider>
  );
}

function PuzzlesMenu({ onBack }: { onBack(): void }) {
  const kit = usePuzzleKit();
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: "menu" });
  const { stats, send } = usePuzzleStats(kit.api);

  useEffect(() => {
    kit.load().then(setPuzzles);
  }, [kit]);

  if (!puzzles || !stats) return <p className="muted">Loading puzzles…</p>;

  if (mode.kind === "menu")
    return (
      <section className="chess-choice">
        <h1>Puzzles</h1>
        <p className="chess-puzzle-stats">
          Puzzle rating <b>{stats.rating}</b> · {stats.solved} solved of {stats.attempts} · Best sprint <b>{stats.bestSprint}</b>
        </p>
        <div className="chess-options chess-modes">
          <button type="button" className="chess-mode" onClick={() => setMode({ kind: "rated" })}>
            <b>Rated puzzles</b>
            <span className="muted">Puzzles picked for your level. Solve them first time to raise your rating.</span>
          </button>
          <button type="button" className="chess-mode" onClick={() => setMode({ kind: "sprint" })}>
            <b>Puzzle sprint</b>
            <span className="muted">Three minutes, three strikes. Puzzles start easy and get harder with each one you solve.</span>
          </button>
        </div>
        <h2 className="chess-subhead">Practise a theme</h2>
        <div className="chess-options chess-themes">
          {kit.themes.map((t) => (
            <button key={t.id} type="button" onClick={() => setMode({ kind: "theme", theme: t.id })}>
              {t.label}
            </button>
          ))}
        </div>
        {kit.note && <p className="muted">{kit.note}</p>}
        <button type="button" className="link" onClick={onBack}>
          ‹ Back
        </button>
      </section>
    );

  if (mode.kind === "sprint") return <Sprint puzzles={puzzles} best={stats.bestSprint} onEnd={(score) => send({ sprint: score })} onBack={() => setMode({ kind: "menu" })} />;

  return (
    <PuzzleRun
      key={mode.kind === "theme" ? mode.theme : "rated"}
      puzzles={puzzles}
      rating={stats.rating}
      seen={stats.seen}
      theme={mode.kind === "theme" ? mode.theme : undefined}
      onResult={mode.kind === "rated" ? (p, solved) => send({ id: p.id, solved }) : undefined}
      onBack={() => setMode({ kind: "menu" })}
    />
  );
}

/** One puzzle after another: rated (results sent) or a theme (just for practice). */
function PuzzleRun({
  puzzles,
  rating,
  seen,
  theme,
  onResult,
  onBack,
}: {
  puzzles: Puzzle[];
  rating: number;
  seen: string[];
  theme?: string;
  onResult?(p: Puzzle, solved: boolean): Promise<PuzzleAnswer | null>;
  onBack(): void;
}) {
  const kit = usePuzzleKit();
  const used = useRef(new Set(seen));
  const next = useCallback(() => {
    const p = pickPuzzle(puzzles, rating, used.current, Math.random, theme);
    if (p) used.current.add(p.id);
    return p;
  }, [puzzles, rating, theme]);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(() => next());
  const [result, setResult] = useState<{ solved: boolean; change: number | null } | null>(null);
  const [streak, setStreak] = useState(0);
  const label = theme ? kit.themes.find((t) => t.id === theme)?.label : "Rated puzzles";

  if (!puzzle) return <p className="muted">No puzzles for that theme.</p>;

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        <PuzzleBoard
          key={puzzle.id}
          puzzle={puzzle}
          onDone={async ({ solved }) => {
            setStreak((s) => (solved ? s + 1 : 0));
            setResult({ solved, change: null });
            const answer = await onResult?.(puzzle, solved);
            if (answer?.rated) setResult({ solved, change: answer.change });
          }}
        />
      </div>
      <div className="chess-side">
        <h2>{label}</h2>
        <p className="chess-puzzle-stats">
          {onResult ? (
            <>
              Your rating <b>{rating}</b>
              {result?.change != null && <span className={result.change >= 0 ? "up" : "down"}> {result.change >= 0 ? `+${result.change}` : result.change}</span>}
            </>
          ) : (
            "Practice: your rating doesn't change."
          )}
        </p>
        <p className="muted">
          Puzzle rated {puzzle.rating} · Streak {streak}
        </p>
        {result && (
          <p className="chess-actions">
            <button
              type="button"
              className="primary"
              onClick={() => {
                setResult(null);
                setPuzzle(next());
              }}
            >
              Next puzzle
            </button>
          </p>
        )}
        {result && (
          <p className="muted">
            Themes: {puzzle.themes.map((t) => kit.themes.find((x) => x.id === t)?.label ?? t.replace(/([A-Z])/g, " $1").toLowerCase()).join(", ")}
          </p>
        )}
        <p className="chess-actions">
          <button type="button" className="link" onClick={onBack}>
            ‹ All puzzles
          </button>
        </p>
      </div>
    </section>
  );
}

/** Three minutes and three strikes: solve as many as you can, getting harder as you go. */
function Sprint({ puzzles, best, onEnd, onBack }: { puzzles: Puzzle[]; best: number; onEnd(score: number): void; onBack(): void }) {
  const [phase, setPhase] = useState<"ready" | "running" | "over">("ready");
  const [score, setScore] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const used = useRef(new Set<string>());
  const pick = useCallback(
    (solved: number) => {
      const p = pickPuzzle(puzzles, sprintRating(solved), used.current, Math.random);
      if (p) used.current.add(p.id);
      return p;
    },
    [puzzles],
  );
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const left = Math.max(0, endsAt - now);
  const ended = useRef(false);

  useEffect(() => {
    if (phase !== "running") return;
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [phase]);

  const end = useCallback(
    (final: number) => {
      if (ended.current) return;
      ended.current = true;
      setPhase("over");
      onEnd(final);
    },
    [onEnd],
  );
  useEffect(() => {
    if (phase === "running" && left === 0) end(score);
  }, [phase, left, score, end]);

  const start = () => {
    used.current = new Set();
    ended.current = false;
    setScore(0);
    setStrikes(0);
    setPuzzle(pick(0));
    setEndsAt(Date.now() + SPRINT_MS);
    setNow(Date.now());
    setPhase("running");
  };

  const mmss = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}`;
  const verdict = useMemo(() => (score > best ? "A new best!" : `Your best is ${best}.`), [score, best]);

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        {phase === "running" && puzzle ? (
          <PuzzleBoard
            key={puzzle.id}
            puzzle={puzzle}
            strict
            onDone={({ solved }) => {
              const s = solved ? score + 1 : score;
              const k = solved ? strikes : strikes + 1;
              setScore(s);
              setStrikes(k);
              if (k >= SPRINT_STRIKES) return end(s);
              window.setTimeout(() => setPuzzle(pick(s)), solved ? 350 : 700);
            }}
          />
        ) : (
          <div className="chess-sprint-intro">
            <p className="chess-sprint-big">{phase === "over" ? score : "3:00"}</p>
            <p>{phase === "over" ? `Puzzles solved. ${verdict}` : `Solve as many puzzles as you can in three minutes. Three wrong moves and it's over. Your best: ${best}.`}</p>
          </div>
        )}
      </div>
      <div className="chess-side">
        <h2>Puzzle sprint</h2>
        {phase === "running" && (
          <>
            <p className="chess-sprint-clock">{mmss}</p>
            <p className="chess-puzzle-stats">
              Solved <b>{score}</b> · Strikes{" "}
              <span className="chess-strikes" aria-label={`${strikes} of ${SPRINT_STRIKES}`}>
                {Array.from({ length: SPRINT_STRIKES }, (_, i) => (
                  <span key={i} className={i < strikes ? "on" : ""}>
                    ✕
                  </span>
                ))}
              </span>
            </p>
          </>
        )}
        <p className="chess-actions">
          {phase !== "running" && (
            <button type="button" className="primary" onClick={start}>
              {phase === "over" ? "Go again" : "Start"}
            </button>
          )}
          {phase === "running" && (
            <button type="button" onClick={() => end(score)}>
              Stop
            </button>
          )}
          <button type="button" className="link" onClick={onBack}>
            ‹ All puzzles
          </button>
        </p>
      </div>
    </section>
  );
}
