"use client";

import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { LESSONS, acceptsMove, type Lesson, type LessonStep } from "@/lib/chess/lessons";
import type { Side } from "@/lib/chess/settings";
import { Board } from "./Board";
import { loadProgress, saveProgress, type Progress } from "./progress";

const play = (c: Chess, m: string) => c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });

/** Learn: a list of lessons, each a few steps of explanation and moves to find. */
export function Learn({ onBack }: { onBack(): void }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [open, setOpen] = useState<Lesson | null>(null);
  useEffect(() => setProgress(loadProgress()), []);

  if (open)
    return (
      <LessonView
        key={open.id}
        lesson={open}
        onComplete={() => setProgress(saveProgress((p) => ({ ...p, lessons: { ...p.lessons, [open.id]: true } })))}
        onNext={() => {
          const i = LESSONS.indexOf(open);
          setOpen(LESSONS[i + 1] ?? null);
        }}
        onBack={() => setOpen(null)}
      />
    );

  const done = LESSONS.filter((l) => progress?.lessons[l.id]).length;
  return (
    <section className="chess-choice">
      <h1>Learn</h1>
      <p className="muted">
        {done} of {LESSONS.length} lessons done. New to chess? Start at the top.
      </p>
      <ol className="chess-lesson-list">
        {LESSONS.map((l, i) => (
          <li key={l.id}>
            <button type="button" onClick={() => setOpen(l)}>
              <span className={`chess-lesson-no${progress?.lessons[l.id] ? " done" : ""}`} aria-label={progress?.lessons[l.id] ? "Done" : undefined}>
                {progress?.lessons[l.id] ? "✓" : i + 1}
              </span>
              <span>
                <b>{l.title}</b>
                <span className="muted"> {l.blurb}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="link" onClick={onBack}>
        ‹ Back
      </button>
    </section>
  );
}

function LessonView({ lesson, onComplete, onNext, onBack }: { lesson: Lesson; onComplete(): void; onNext(): void; onBack(): void }) {
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const step = lesson.steps[index];
  const last = index === lesson.steps.length - 1;
  const [stepDone, setStepDone] = useState(step.kind === "read");

  const next = () => {
    if (last) {
      setFinished(true);
      return onComplete();
    }
    setIndex(index + 1);
    setStepDone(lesson.steps[index + 1].kind === "read");
  };

  if (finished)
    return (
      <section className="chess-choice">
        <h1>Lesson complete</h1>
        <p>
          You finished <b>{lesson.title}</b>.
        </p>
        <p className="chess-actions">
          {LESSONS.indexOf(lesson) < LESSONS.length - 1 && (
            <button type="button" className="primary" onClick={onNext}>
              Next lesson
            </button>
          )}
          <button type="button" onClick={onBack}>
            All lessons
          </button>
        </p>
      </section>
    );

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        {step.kind === "read" ? (
          <Board
            fen={step.fen ?? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"}
            orientation="w"
            movable={false}
            lastMove={null}
            onMove={() => {}}
            arrows={(step.arrows ?? []).map(([from, to]) => ({ from, to, kind: "played" as const }))}
            highlight={step.highlight}
          />
        ) : (
          <MoveStep key={index} step={step} onDone={() => setStepDone(true)} />
        )}
      </div>
      <div className="chess-side">
        <h2>
          {lesson.title} · {index + 1} of {lesson.steps.length}
        </h2>
        <div className="chess-lesson-progress" aria-hidden="true">
          <span style={{ width: `${((index + (stepDone ? 1 : 0)) / lesson.steps.length) * 100}%` }} />
        </div>
        <p className="chess-lesson-text">{step.text}</p>
        <p className="chess-actions">
          <button type="button" className="primary" onClick={next} disabled={!stepDone}>
            {last ? "Finish" : "Next"}
          </button>
          <button type="button" className="link" onClick={onBack}>
            ‹ All lessons
          </button>
        </p>
      </div>
    </section>
  );
}

/** A position where the learner must find the move (and, for some, play on through a short line). */
function MoveStep({ step, onDone }: { step: Extract<LessonStep, { kind: "move" }>; onDone(): void }) {
  const side = step.fen.split(" ")[1] as Side;
  const [moves, setMoves] = useState<string[]>([]);
  const [misses, setMisses] = useState(0);
  const [message, setMessage] = useState<{ text: string; kind: "good" | "bad" } | null>(null);
  const [complete, setComplete] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const chess = new Chess(step.fen);
  for (const m of moves) play(chess, m);
  const lastMove = moves.at(-1);
  const line = step.line ?? [];
  // Which move of the line we are waiting for: the first is checked by `acceptsMove`, later ones must match the line.
  const expected = moves.length === 0 ? null : line[moves.length - 1];

  const finish = () => {
    setComplete(true);
    setMessage({ text: step.done, kind: "good" });
    onDone();
  };

  const onMove = (uci: string) => {
    const ok = moves.length === 0 ? acceptsMove(step, uci) : uci === expected || (expected?.length === 5 && expected.startsWith(uci));
    if (!ok) {
      setMisses((n) => n + 1);
      setMessage({ text: "Not quite. Try again.", kind: "bad" });
      return;
    }
    const played = [...moves, uci];
    setMessage(null);
    setMoves(played);
    if (played.length > line.length) return finish();
    // The opponent's reply from the line, then wait for the learner's next move.
    const reply = line[played.length - 1];
    timer.current = window.setTimeout(() => {
      const after = [...played, reply];
      setMoves(after);
      if (after.length > line.length) finish();
    }, 500);
  };

  const hintFrom = (() => {
    if (misses < 2 || complete) return [];
    if (moves.length > 0) return expected ? [expected.slice(0, 2)] : [];
    if (Array.isArray(step.accept)) return [step.accept[0].slice(0, 2)];
    if (step.accept === "mate") {
      const mate = chess.moves({ verbose: true }).find((m) => {
        const c = new Chess(step.fen);
        c.move(m.san);
        return c.isCheckmate();
      });
      return mate ? [mate.from] : [];
    }
    return [];
  })();

  return (
    <div className="chess-puzzle">
      <Board
        fen={chess.fen()}
        orientation={side}
        movable={!complete && chess.turn() === side}
        lastMove={lastMove ? [lastMove.slice(0, 2), lastMove.slice(2, 4)] : null}
        onMove={onMove}
        highlight={hintFrom}
      />
      <p className={`chess-puzzle-msg ${message?.kind ?? ""}`} role="status">
        {message?.text ?? (hintFrom.length ? "Hint: move the highlighted piece." : "Your move.")}
      </p>
    </div>
  );
}
