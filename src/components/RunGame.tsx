"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { COLS, LIVES, newRun, steer, step, tickMs, type Dir, type Run } from "@/lib/run/engine";

type Saved = { kind: "ok" | "error"; text: string };

/** What to draw on each tile: the maze, then the black holes, then the student on top. */
export function tileClasses(g: Run): string[] {
  const kinds: Record<string, string> = { "#": "mz mz-wall", ".": "mz mz-dot", o: "mz mz-coffee", " ": "mz" };
  const cells = g.tiles.flatMap((row) => row.map((t) => kinds[t]));
  for (const c of g.chasers) cells[c.y * COLS + c.x] = g.power > 0 ? "mz mz-hole mz-weak" : "mz mz-hole";
  if (!g.over) cells[g.player.y * COLS + g.player.x] = "mz mz-me";
  return cells;
}

const KEYS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };

/** Black Hole Run: collect XP around the maze, keep clear of the black holes. The best score of the week goes on the leaderboard by itself. */
export function RunGame() {
  const [game, setGame] = useState<Run | null>(null);
  const [paused, setPaused] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const startedAt = useRef(0);
  const reported = useRef(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const playing = game !== null && !game.over && !paused;

  const start = useCallback(() => {
    startedAt.current = Date.now();
    reported.current = false;
    setSaved(null);
    setPaused(false);
    setGame(newRun(Math.floor(Math.random() * 2 ** 31)));
  }, []);

  const go = useCallback((dir: Dir) => setGame((g) => (g ? steer(g, dir) : g)), []);

  // The clock, faster each round.
  const round = game?.round ?? 1;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setGame((g) => (g ? step(g) : g)), tickMs(round));
    return () => clearInterval(timer);
  }, [playing, round]);

  // Keys. Arrow keys would otherwise scroll the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "p" || e.key === "P") return setPaused((p) => !p);
      const dir = KEYS[e.key];
      if (!dir || !playing) return;
      e.preventDefault();
      go(dir);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, go]);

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
    const result = { score: game.score, round: game.round, ticks: game.ticks, ms: Date.now() - startedAt.current };
    (async () => {
      try {
        const res = await fetch("/api/run/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(result) });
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

  // A swipe on the maze steers, for phones.
  const onTouchEnd = (e: React.TouchEvent) => {
    const from = touch.current;
    const end = e.changedTouches[0];
    touch.current = null;
    if (!from || !end) return;
    const dx = end.clientX - from.x;
    const dy = end.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  const shown = game ?? newRun(0);
  const arrow = (label: string, name: string, dir: Dir) => (
    <button type="button" aria-label={name} disabled={!playing} onClick={() => go(dir)} className={`pad-${dir}`}>
      {label}
    </button>
  );

  return (
    <main className="stack run-page">
      <Link href="/">← Back</Link>
      <section className="card run-game">
        <div
          className="well-wrap"
          onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
          onTouchEnd={onTouchEnd}
        >
          <div className="maze" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
            {tileClasses(shown).map((name, i) => (
              <span key={i} className={name} />
            ))}
          </div>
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
        <div className="stack-side">
          <h2>Black Hole Run</h2>
          <dl className="stack-stats">
            <dt>Score</dt>
            <dd>{(game?.score ?? 0).toLocaleString("en-US")}</dd>
            <dt>Round</dt>
            <dd>{game?.round ?? 1}</dd>
            <dt>Lives</dt>
            <dd>{game?.lives ?? LIVES}</dd>
          </dl>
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
            <Link href="/leaderboard#run">This week&apos;s leaderboard →</Link>
          </p>
          <p className="muted stack-keys">Collect the XP. Black holes cost a life; after a coffee you can clear them for a moment. Arrow keys or swipe to steer · P pause</p>
        </div>
        <div className="run-pad">
          {arrow("↑", "Up", "up")}
          {arrow("←", "Left", "left")}
          {arrow("↓", "Down", "down")}
          {arrow("→", "Right", "right")}
        </div>
      </section>
    </main>
  );
}
