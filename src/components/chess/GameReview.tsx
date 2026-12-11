"use client";

import { Chess } from "chess.js";
import { useEffect, useMemo, useState } from "react";
import { GRADE_LABEL, MATE, finalEval, forWhite, gradeCounts, openingOf, reviewGame, type Grade, type MoveReview, type PositionEval } from "@/lib/chess/analysis";
import { createEngine } from "@/lib/chess/engine";
import type { Side } from "@/lib/chess/settings";
import { Board, type Arrow, positionAfter } from "./Board";

/** "+1.4", "−0.3", "#3" (White mates in 3), "−#2". */
export function evalText(score: number): string {
  if (Math.abs(score) > MATE - 1000) return `${score > 0 ? "" : "−"}#${MATE - Math.abs(score)}`;
  const pawns = (score / 100).toFixed(1);
  return score > 0 ? `+${pawns}` : score < 0 ? `−${pawns.slice(1)}` : "0.0";
}

/** Every position of the game looked at by the engine in turn; the list fills in as answers arrive. */
function useEvals(moves: string[]) {
  const [evals, setEvals] = useState<(PositionEval | undefined)[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    let engine: ReturnType<typeof createEngine> | null = null;
    (async () => {
      try {
        engine = createEngine();
        const chess = new Chess();
        for (let i = 0; i <= moves.length; i++) {
          if (i > 0) chess.move({ from: moves[i - 1].slice(0, 2), to: moves[i - 1].slice(2, 4), promotion: moves[i - 1][4] });
          let e = finalEval(chess);
          if (!e) {
            const { best, score, second } = await engine.evaluate(chess.fen());
            e = { best, score: forWhite(score ?? 0, chess.turn()), second: second === null ? null : forWhite(second, chess.turn()) };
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
      engine?.quit();
    };
  }, [moves]);
  return { evals, failed };
}

/** The opening list, loaded only when a review opens. */
function useOpenings() {
  const [openings, setOpenings] = useState<Record<string, string>>({});
  useEffect(() => {
    let current = true;
    fetch("/chess/openings.json")
      .then((r) => (r.ok ? r.json() : {}))
      .then((o) => current && setOpenings(o))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);
  return openings;
}

/** Annotation symbols for the grades that use them; the others draw a shape. */
const SYMBOL: Partial<Record<Grade, string>> = { brilliant: "!!", great: "!", inaccuracy: "?!", mistake: "?", blunder: "??" };

/** A grade as a small round icon: the usual chess annotation marks, a star for best, a tick for good, a book. */
export function GradeIcon({ grade, title = true }: { grade: Grade; title?: boolean }) {
  const symbol = SYMBOL[grade];
  return (
    <svg className={`gi ${grade}`} viewBox="0 0 20 20" role="img" aria-label={GRADE_LABEL[grade]}>
      {title && <title>{GRADE_LABEL[grade]}</title>}
      <circle cx="10" cy="10" r="9.5" />
      {symbol ? (
        <text x="10" y="14.2" textAnchor="middle" fontSize={symbol.length > 1 ? 10.5 : 12.5}>
          {symbol}
        </text>
      ) : grade === "best" ? (
        <polygon points="10,4 11.8,8.2 16.2,8.4 12.8,11.2 13.9,15.6 10,13.2 6.1,15.6 7.2,11.2 3.8,8.4 8.2,8.2" />
      ) : grade === "good" ? (
        <polyline points="5.5,10.5 8.6,13.5 14.5,6.8" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M4.5 6.2c2-.8 3.9-.6 5.5.6v8.2c-1.6-1.1-3.5-1.3-5.5-.6zM15.5 6.2c-2-.8-3.9-.6-5.5.6v8.2c1.6-1.1 3.5-1.3 5.5-.6z" />
      )}
    </svg>
  );
}

const MOVE_NO = (r: MoveReview) => `${Math.ceil(r.ply / 2)}.${r.side === "b" ? ".." : ""}`;

/** A finished game, move by move: grades, the better move as an arrow, the opening and well-known patterns. */
export function GameReview({ moves, white, black, orientation, onClose }: { moves: string[]; white: string; black: string; orientation: Side; onClose(): void }) {
  const { evals, failed } = useEvals(moves);
  const openings = useOpenings();
  const reviews = useMemo(() => reviewGame(moves, evals, openings), [moves, evals, openings]);
  const [ply, setPly] = useState(moves.length);
  const [flipped, setFlipped] = useState(false);
  const done = evals.filter(Boolean).length;
  const total = moves.length + 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const to = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: moves.length }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      setPly(Math.max(0, Math.min(moves.length, to)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ply, moves.length]);

  const { fen, lastMove } = positionAfter(moves.slice(0, ply));
  const shown = ply > 0 ? reviews[ply - 1] : null;
  const arrows: Arrow[] = shown?.better
    ? [
        { from: shown.uci.slice(0, 2), to: shown.uci.slice(2, 4), kind: "played" },
        { from: shown.better.uci.slice(0, 2), to: shown.better.uci.slice(2, 4), kind: "best" },
      ]
    : [];
  const opening = openingOf(reviews);
  const score = evals[ply]?.score;

  return (
    <section className="card chess-game chess-review">
      <div className="chess-board-col">
        <EvalGraph evals={evals} total={total} ply={ply} reviews={reviews} onPick={setPly} />
        <Board
          fen={fen}
          orientation={flipped ? (orientation === "w" ? "b" : "w") : orientation}
          movable={false}
          lastMove={lastMove}
          onMove={() => {}}
          arrows={arrows}
          badge={shown?.grade ? { square: shown.uci.slice(2, 4), node: <GradeIcon grade={shown.grade} /> } : null}
        />
        <p className="chess-review-nav">
          <button type="button" aria-label="First move" onClick={() => setPly(0)} disabled={ply === 0}>
            ⏮
          </button>
          <button type="button" aria-label="Previous move" onClick={() => setPly(ply - 1)} disabled={ply === 0}>
            ◀
          </button>
          <span className="chess-review-eval" title="Engine evaluation, from White's side">
            {score === undefined ? "…" : evalText(score)}
          </span>
          <button type="button" aria-label="Next move" onClick={() => setPly(ply + 1)} disabled={ply === moves.length}>
            ▶
          </button>
          <button type="button" aria-label="Last move" onClick={() => setPly(moves.length)} disabled={ply === moves.length}>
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
        <p className="muted" role="status">
          {failed ? "The engine couldn't start, so moves can't be graded. Try reloading the page." : done < total ? `Analysing… ${done} of ${total} positions` : "Analysis complete. Use ← → to step through."}
        </p>
        <Summary reviews={reviews} white={white} black={black} />
        <MoveCard review={shown} />
        <ol className="chess-review-moves">
          {reviews.map((r) => (
            <li key={r.ply} className={r.side}>
              <button type="button" aria-current={r.ply === ply ? "true" : undefined} onClick={() => setPly(r.ply)}>
                <span className="no">{MOVE_NO(r)}</span>
                <span className="san">{r.san}</span>
                {r.grade && LISTED.includes(r.grade) && <GradeIcon grade={r.grade} />}
              </button>
            </li>
          ))}
        </ol>
        <p className="chess-actions">
          <button type="button" className="primary" onClick={onClose}>
            Back
          </button>
        </p>
      </div>
    </section>
  );
}

function MoveCard({ review }: { review: MoveReview | null }) {
  if (!review) return <p className="chess-review-card muted">The starting position. Step forward to see each move.</p>;
  return (
    <div className="chess-review-card">
      <p>
        <b>
          {MOVE_NO(review)} {review.san}
        </b>{" "}
        {review.grade ? (
          <span className={`grade ${review.grade}`}>
            <GradeIcon grade={review.grade} title={false} /> {GRADE_LABEL[review.grade]}
          </span>
        ) : (
          <span className="muted">analysing…</span>
        )}
      </p>
      {review.better && (
        <p>
          Best was <b>{review.better.san}</b>
          {review.loss > 0 && review.loss < 1000 && <span className="muted"> (this move gave up {(review.loss / 100).toFixed(1)} pawns)</span>}.
        </p>
      )}
      {review.opening && <p className="muted">{review.opening}</p>}
      {review.notes.length > 0 && (
        <p className="chess-review-notes">
          {review.notes.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </p>
      )}
    </div>
  );
}

const SHOWN: Grade[] = ["brilliant", "great", "best", "good", "inaccuracy", "mistake", "blunder"];
/** Grades marked in the move list; best and good moves are the norm and would only add noise. */
const LISTED: Grade[] = ["brilliant", "great", "inaccuracy", "mistake", "blunder"];

function Summary({ reviews, white, black }: { reviews: MoveReview[]; white: string; black: string }) {
  return (
    <table className="chess-review-summary">
      <thead>
        <tr>
          <th />
          {SHOWN.map((g) => (
            <th key={g}>
              <GradeIcon grade={g} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(["w", "b"] as Side[]).map((side) => {
          const c = gradeCounts(reviews, side);
          return (
            <tr key={side}>
              <th>
                <span className={`chess-dot ${side}`} aria-hidden /> {side === "w" ? white : black}
              </th>
              {SHOWN.map((g) => (
                <td key={g}>{c[g]}</td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Who was ahead over the game: White above the line, Black below. Click to jump to a move. */
function EvalGraph({ evals, total, ply, reviews, onPick }: { evals: (PositionEval | undefined)[]; total: number; ply: number; reviews: MoveReview[]; onPick(ply: number): void }) {
  const W = 100;
  const H = 24;
  const x = (i: number) => (total > 1 ? (i / (total - 1)) * W : 0);
  // Squash so small edges still show and mates don't flatten the rest.
  const y = (s: number) => H / 2 - (Math.tanh(s / 400) * H) / 2;
  const pts = evals.map((e, i) => (e ? `${x(i)},${y(e.score)}` : null)).filter(Boolean);
  const marks = reviews.filter((r) => r.grade === "mistake" || r.grade === "blunder");
  return (
    <svg
      className="chess-review-graph"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Evaluation over the game"
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        onPick(Math.round(((e.clientX - box.left) / box.width) * (total - 1)));
      }}
    >
      {pts.length > 1 && <polygon className="area" points={`${x(0)},${H} ${pts.join(" ")} ${pts.at(-1)!.split(",")[0]},${H}`} />}
      <line className="mid" x1={0} x2={W} y1={H / 2} y2={H / 2} />
      {marks.map((r) => evals[r.ply] && <circle key={r.ply} className={`mark ${r.grade}`} cx={x(r.ply)} cy={y(evals[r.ply]!.score)} r={0.9} />)}
      <line className="now" x1={x(ply)} x2={x(ply)} y1={0} y2={H} />
    </svg>
  );
}
