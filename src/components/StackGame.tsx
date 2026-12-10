"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { fallMs, hardDrop, move, newGame, rotate, SHAPES, softDrop, tick, viewWithGhost, type Game } from "@/lib/stack/engine";

type Saved = { kind: "ok" | "error"; text: string };

/** The well or the "next" preview. Each square is coloured by which shape it came from; a negative number is where the falling shape will land. */
export function Squares({ cells, className }: { cells: number[][]; className: string }) {
  return (
    <div className={className} style={{ gridTemplateColumns: `repeat(${cells[0].length}, 1fr)` }}>
      {cells.flatMap((row, r) => row.map((cell, c) => <span key={`${r}-${c}`} className={cell > 0 ? `sq sq${cell}` : cell < 0 ? `sq ghost sq${-cell}` : "sq"} />))}
    </div>
  );
}

/** 42 Stack: shapes fall, full rows clear. The best score of the week goes on the leaderboard by itself. */
export function StackGame() {
  const [game, setGame] = useState<Game | null>(null);
  const [paused, setPaused] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const startedAt = useRef(0);
  const reported = useRef(false);

  const playing = game !== null && !game.over && !paused;

  const start = useCallback(() => {
    startedAt.current = Date.now();
    reported.current = false;
    setSaved(null);
    setPaused(false);
    setGame(newGame(Math.floor(Math.random() * 2 ** 31)));
  }, []);

  const act = useCallback((change: (g: Game) => Game) => setGame((g) => (g && !g.over ? change(g) : g)), []);

  // The clock: one row down every so often, faster each level.
  const level = game?.level ?? 1;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => act(tick), fallMs(level));
    return () => clearInterval(timer);
  }, [playing, level, act]);

  // Keys. Arrow keys and space would otherwise scroll the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "p" || e.key === "P") return setPaused((p) => !p);
      if (!playing) return;
      const moves: Record<string, (g: Game) => Game> = {
        ArrowLeft: (g) => move(g, -1),
        ArrowRight: (g) => move(g, 1),
        ArrowUp: rotate,
        ArrowDown: softDrop,
        " ": hardDrop,
      };
      const change = moves[e.key];
      if (!change) return;
      e.preventDefault();
      act(change);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, act]);

  // Looking away pauses the game.
  useEffect(() => {
    const onHide = () => document.hidden && setPaused(true);
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // When the game ends, send the result once. Who played is known from the sign-in, not sent from here.
  useEffect(() => {
    if (!game?.over || reported.current) return;
    reported.current = true;
    const result = { score: game.score, rows: game.rows, placed: game.placed, ms: Date.now() - startedAt.current };
    (async () => {
      try {
        const res = await fetch("/api/stack/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(result) });
        const body = await res.json();
        if (res.status === 401) return window.location.assign("/signin");
        if (!res.ok) return setSaved({ kind: "error", text: `Your score was not saved. ${body?.error?.message ?? ""}`.trim() });
        const best = Number(body.best).toLocaleString("en-US");
        setSaved({ kind: "ok", text: body.improved ? `Saved: ${best} is your best this week.` : `Saved. Your best this week is still ${best}.` });
      } catch {
        setSaved({ kind: "error", text: "Your score was not saved: can't reach the server." });
      }
    })();
  }, [game]);

  const empty = newGame(0);
  const cells = game ? viewWithGhost(game) : empty.board;
  const button = (label: string, name: string, change: (g: Game) => Game) => (
    <button type="button" aria-label={name} disabled={!playing} onClick={() => act(change)}>
      {label}
    </button>
  );

  return (
    <main className="stack stack-page game-page">
      <section className="stack-game">
        <div className="well-wrap">
          <Squares cells={cells} className="well" />
          {(!game || game.over || paused) && (
            <div className="well-cover">
              {game?.over && <p className="well-word">Game over</p>}
              {game?.over && <p>{game.score.toLocaleString("en-US")} points</p>}
              {paused && !game?.over && <p className="well-word">Paused</p>}
              {paused && game && !game.over ? (
                <button type="button" className="primary" onClick={() => setPaused(false)}>
                  Resume
                </button>
              ) : (
                <button type="button" className="primary" onClick={start}>
                  {game ? "Play again" : "Start"}
                </button>
              )}
            </div>
          )}
        </div>
        <div className="stack-side game-side">
          <h1 className="game-title">42 Stack</h1>
          <dl className="stack-stats game-stats">
            <div className="game-stat big">
              <dt>Score</dt>
              <dd>{(game?.score ?? 0).toLocaleString("en-US")}</dd>
            </div>
            <div className="game-stat">
              <dt>Rows</dt>
              <dd>{game?.rows ?? 0}</dd>
            </div>
            <div className="game-stat">
              <dt>Level</dt>
              <dd>{game?.level ?? 1}</dd>
            </div>
          </dl>
          <h2>Next</h2>
          <div className="next-box">{game && !game.over && <Squares cells={SHAPES[game.next].map((row) => row.map((c) => (c ? game.next + 1 : 0)))} className="next" />}</div>
          {game && !game.over && (
            <button type="button" onClick={() => setPaused((p) => !p)}>
              {paused ? "Resume" : "Pause"}
            </button>
          )}
          {saved && (
            <p className={saved.kind === "error" ? "error" : "registered"} role="status">
              {saved.text}
            </p>
          )}
          <p>
            <Link href="/leaderboard#stack">This week&apos;s leaderboard</Link>
          </p>
          <p className="muted stack-keys">← → move, ↑ turns, ↓ moves down, space drops. P pauses.</p>
        </div>
        <div className="stack-pad">
          {button("←", "Move left", (g) => move(g, -1))}
          {button("⟳", "Turn", rotate)}
          {button("→", "Move right", (g) => move(g, 1))}
          {button("↓", "Down", softDrop)}
          {button("⤓", "Drop", hardDrop)}
        </div>
      </section>
    </main>
  );
}
