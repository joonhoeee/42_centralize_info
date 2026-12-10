"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { COLS, LIVES, newRun, steer, step, tickMs, type Dir, type Run } from "@/lib/run/engine";

type Saved = { kind: "ok" | "error"; text: string };

/** Ticks of coffee left when the cleared black holes start to blink, as a warning. */
export const COFFEE_ENDING = 12;

/**
 * Which corners of a wall tile are rounded: a corner is rounded where neither wall beside it goes on,
 * so neighbouring walls join into one smooth corridor edge instead of a row of squares.
 */
function wallCorners(tiles: string[][], x: number, y: number): string {
  const wall = (dx: number, dy: number) => tiles[y + dy]?.[x + dx] === "#";
  const n = wall(0, -1), s = wall(0, 1), w = wall(-1, 0), e = wall(1, 0);
  return [!n && !w && "r-tl", !n && !e && "r-tr", !s && !w && "r-bl", !s && !e && "r-br"].filter(Boolean).join(" ");
}

/** What to draw on each tile: the maze, then the black holes, then the student on top. */
export function tileClasses(g: Run): string[] {
  const kinds: Record<string, string> = { "#": "mz mz-wall", ".": "mz mz-dot", o: "mz mz-coffee", " ": "mz" };
  const cells = g.tiles.flatMap((row, y) =>
    row.map((t, x) => {
      if (t !== "#") return kinds[t];
      const corners = wallCorners(g.tiles, x, y);
      return corners ? `mz mz-wall ${corners}` : "mz mz-wall";
    }),
  );
  const hole = g.power > 0 ? (g.power <= COFFEE_ENDING ? "mz mz-hole mz-weak mz-ending" : "mz mz-hole mz-weak") : "mz mz-hole";
  for (const c of g.chasers) cells[c.y * COLS + c.x] = hole;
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
    <main className="stack run-page game-page">
      <section className="run-game">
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
        <div className="stack-side game-side">
          <h1 className="game-title">Black Hole Run</h1>
          <dl className="stack-stats game-stats">
            <div className="game-stat big">
              <dt>Score</dt>
              <dd>{(game?.score ?? 0).toLocaleString("en-US")}</dd>
            </div>
            <div className="game-stat">
              <dt>Round</dt>
              <dd>{game?.round ?? 1}</dd>
            </div>
            <div className="game-stat">
              <dt>Lives</dt>
              <dd aria-label={`${game?.lives ?? LIVES} of ${LIVES}`}>
                {Array.from({ length: LIVES }, (_, i) => (
                  <span key={i} className={i < (game?.lives ?? LIVES) ? "life" : "life lost"} />
                ))}
              </dd>
            </div>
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
            <Link href="/leaderboard#run">This week&apos;s leaderboard</Link>
          </p>
          <ul className="game-legend" aria-label="What's in the maze">
            <li>
              <span className="mz mz-me" aria-hidden="true" /> You
            </li>
            <li>
              <span className="mz mz-dot" aria-hidden="true" /> XP, 10 points
            </li>
            <li>
              <span className="mz mz-coffee" aria-hidden="true" /> Coffee: clear black holes for a while
            </li>
            <li>
              <span className="mz mz-hole" aria-hidden="true" /> Black hole: costs a life
            </li>
          </ul>
          <p className="muted stack-keys">Arrow keys or swipe to steer. P pauses.</p>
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
