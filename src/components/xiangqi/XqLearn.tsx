"use client";

import { useEffect, useRef, useState } from "react";
import { loadProgress, saveProgress, type Progress } from "@/components/chess/progress";
import type { Side } from "@/lib/chess/settings";
import { XQ_LESSONS, acceptsXqMove, type XqLesson, type XqLessonStep } from "@/lib/xiangqi/lessons";
import { Game, START_FEN, squareName } from "@/lib/xiangqi/rules";
import { XiangqiBoard } from "./XiangqiBoard";

export const XQ_PROGRESS = "xiangqi:progress";
const sq = (uci: string) => /^([a-i](?:10|[1-9]))([a-i](?:10|[1-9]))$/.exec(uci)!;

/** Learn for Chinese chess: the lessons, each a few steps of explanation and moves to find. */
export function XqLearn({ onBack }: { onBack(): void }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [open, setOpen] = useState<XqLesson | null>(null);
  useEffect(() => setProgress(loadProgress(XQ_PROGRESS)), []);

  if (open)
    return (
      <LessonView
        key={open.id}
        lesson={open}
        onComplete={() => setProgress(saveProgress((p) => ({ ...p, lessons: { ...p.lessons, [open.id]: true } }), XQ_PROGRESS))}
        onNext={() => setOpen(XQ_LESSONS[XQ_LESSONS.indexOf(open) + 1] ?? null)}
        onBack={() => setOpen(null)}
      />
    );

  const done = XQ_LESSONS.filter((l) => progress?.lessons[l.id]).length;
  return (
    <section className="chess-choice">
      <h1>Learn</h1>
      <p className="muted">
        {done} of {XQ_LESSONS.length} lessons done. New to Chinese chess? Start at the top.
      </p>
      <ol className="chess-lesson-list">
        {XQ_LESSONS.map((l, i) => (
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

function LessonView({ lesson, onComplete, onNext, onBack }: { lesson: XqLesson; onComplete(): void; onNext(): void; onBack(): void }) {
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
          {XQ_LESSONS.indexOf(lesson) < XQ_LESSONS.length - 1 && (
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
          <XiangqiBoard
            fen={step.fen ?? START_FEN}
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
function MoveStep({ step, onDone }: { step: Extract<XqLessonStep, { kind: "move" }>; onDone(): void }) {
  const side = step.fen.split(" ")[1] as Side;
  const [moves, setMoves] = useState<string[]>([]);
  const [misses, setMisses] = useState(0);
  const [message, setMessage] = useState<{ text: string; kind: "good" | "bad" } | null>(null);
  const [complete, setComplete] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const game = new Game(step.fen, moves);
  const lastMove = moves.at(-1);
  const line = step.line ?? [];
  const expected = moves.length === 0 ? null : line[moves.length - 1];

  const finish = () => {
    setComplete(true);
    setMessage({ text: step.done, kind: "good" });
    onDone();
  };

  const onMove = (uci: string) => {
    const ok = moves.length === 0 ? acceptsXqMove(step, uci) : uci === expected;
    if (!ok) {
      setMisses((n) => n + 1);
      setMessage({ text: "Not quite. Try again.", kind: "bad" });
      return;
    }
    const played = [...moves, uci];
    setMessage(null);
    setMoves(played);
    if (played.length > line.length) return finish();
    const reply = line[played.length - 1];
    timer.current = window.setTimeout(() => {
      const after = [...played, reply];
      setMoves(after);
      if (after.length > line.length) finish();
    }, 500);
  };

  // After two misses, highlight the piece to move.
  const hint = (() => {
    if (misses < 2 || complete) return [];
    if (moves.length > 0) return expected ? [sq(expected)[1]] : [];
    if (Array.isArray(step.accept)) return [sq(step.accept[0])[1]];
    if (step.accept === "mate" || step.accept === "win") {
      const win = game.legal().find((m) => acceptsXqMove(step, squareName(m.from) + squareName(m.to)));
      return win ? [squareName(win.from)] : [];
    }
    return [];
  })();

  return (
    <div className="chess-puzzle">
      <XiangqiBoard
        fen={game.fen()}
        orientation={side}
        movable={!complete && game.turn === side}
        lastMove={lastMove ? [sq(lastMove)[1], sq(lastMove)[2]] : null}
        onMove={onMove}
        highlight={hint}
      />
      <p className={`chess-puzzle-msg ${message?.kind ?? ""}`} role="status">
        {message?.text ?? (hint.length ? "Hint: move the highlighted piece." : "Your move.")}
      </p>
    </div>
  );
}
