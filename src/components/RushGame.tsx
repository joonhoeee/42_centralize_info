"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { isRanked } from "@/lib/rush/engine";
import { useRush, type RushSave } from "./useRush";

function saveText(save: RushSave): string {
  if (save.kind === "practice") return "Practice run: not saved. Only 30-second runs count.";
  if (save.kind === "saving") return "Saving your score…";
  if (save.kind === "error") return `Your score was not saved. ${save.message}`;
  return save.improved ? `New best this week: ${save.best} WPM.` : `Saved. Your best this week is still ${save.best} WPM.`;
}

// useLayoutEffect warns when rendered on the server; the caret is only placed in the browser.
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Moulinette Rush: type the passage as fast and as accurately as you can before time runs out. The best WPM of the week goes on the leaderboard by itself. */
export function RushGame() {
  const g = useRush();
  const passageRef = useRef<HTMLParagraphElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);

  // Presentation only: keep the line being typed in view (three lines show), and glide the caret to where the next key lands.
  useBrowserLayoutEffect(() => {
    const p = passageRef.current;
    const cursor = cursorRef.current;
    if (!p || !cursor) return;
    const place = () => {
      const word = p.querySelector<HTMLElement>(".rush-word[data-current]");
      const anchor = p.querySelector<HTMLElement>(".rush-letter[data-caret], .rush-caret");
      if (!word || !anchor) return;
      const line = parseFloat(getComputedStyle(p).lineHeight) || word.offsetHeight;
      p.style.setProperty("--shift", `${-Math.max(0, word.offsetTop - line)}px`);
      cursor.style.setProperty("--x", `${anchor.offsetLeft}px`);
      cursor.style.setProperty("--y", `${anchor.offsetTop}px`);
      cursor.style.setProperty("--h", `${anchor.offsetHeight}px`);
      cursor.dataset.ready = "";
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(p);
    document.fonts?.ready.then(place);
    return () => resize.disconnect();
  }, [g.letters, g.wordIndex, g.charIndex]);

  // The caret holds still while keys come in and blinks once the player pauses.
  useEffect(() => {
    const cursor = cursorRef.current;
    if (!cursor || g.status !== "running") return;
    cursor.dataset.typing = "";
    const idle = setTimeout(() => delete cursor.dataset.typing, 700);
    return () => clearTimeout(idle);
  }, [g.status, g.wordIndex, g.charIndex]);

  // Live WPM jumps about in the first second (it is measured from the first key), so it waits a moment before showing.
  const settling = g.status === "running" && g.live.ms < 1000;
  const timeShare = g.msLeft / (g.duration * 1000);

  return (
    <main className="stack rush-page game-page" data-status={g.status}>
      <section className="rush-game" data-status={g.status} data-focused={g.focused || undefined}>
        <input className="sr-only" {...g.inputProps} />
        <div className="rush-screen">
          <div className="rush-clock" aria-hidden="true" style={{ "--left": timeShare } as CSSProperties} />
          <div className="rush-top">
            <p className="rush-prompt">
              {g.status === "running" ? (
                "Moulinette is grading."
              ) : (
                <>
                  <span className="rush-prompt-keys">Start typing. The clock starts on your first key.</span>
                  <span className="rush-prompt-tap">Tap the words to type.</span>
                </>
              )}
            </p>
            <span className="rush-top-time" aria-hidden="true">
              {g.timeLeft}
            </span>
          </div>
          <div className="rush-view">
            <p className="rush-passage" aria-label="Passage to type" onClick={g.focus} ref={passageRef}>
              <span className="rush-cursor" ref={cursorRef} aria-hidden="true" />
              {g.letters.map((word, i) => (
                <span key={i} className="rush-word" data-current={i === g.wordIndex ? "" : undefined}>
                  {word.map((l, j) => (
                    <span key={j} className="rush-letter" data-state={l.state} data-caret={i === g.wordIndex && j === g.charIndex ? "" : undefined}>
                      {l.char}
                    </span>
                  ))}
                  {i === g.wordIndex && g.charIndex >= word.length && <span className="rush-caret" aria-hidden="true" />}{" "}
                </span>
              ))}
            </p>
          </div>
          {g.result && (
            <div className="rush-result" role="status">
              <p className="rush-result-head">
                Time&apos;s up. <span className="rush-result-kind">{g.ranked ? "Ranked run" : "Practice run"}</span>
              </p>
              <dl>
                <div className="rush-result-wpm">
                  <dt>WPM</dt>
                  <dd>{g.result.wpm}</dd>
                </div>
                <div>
                  <dt>Raw</dt>
                  <dd>{g.result.raw}</dd>
                </div>
                <div>
                  <dt>Accuracy</dt>
                  <dd>{g.result.accuracy}%</dd>
                </div>
              </dl>
              {g.save && (
                <p className="rush-save" data-save={g.save.kind} data-improved={g.save.kind === "ok" && g.save.improved ? "" : undefined}>
                  {saveText(g.save)}
                </p>
              )}
              <div className="rush-result-actions">
                <button type="button" className="primary" onClick={g.restart}>
                  Play again
                </button>
                <span className="rush-keys-only">or press Tab</span>
                <Link href="/leaderboard#rush">This week&apos;s leaderboard</Link>
              </div>
            </div>
          )}
        </div>
      </section>
      <div className="game-side rush-side">
        <h1 className="game-title">Moulinette Rush</h1>
        <dl className="game-stats">
          <div className="game-stat big">
            <dt>Time</dt>
            <dd>{g.timeLeft}</dd>
          </div>
          <div className="game-stat" data-settling={settling || undefined}>
            <dt>WPM</dt>
            <dd>{settling ? "–" : g.live.wpm}</dd>
          </div>
          <div className="game-stat">
            <dt>Accuracy</dt>
            <dd>{g.live.keystrokes ? `${g.live.accuracy}%` : "–"}</dd>
          </div>
        </dl>
        <div className="rush-quiet rush-options">
          <div className="rush-durations" role="group" aria-label="Length of a run">
            {g.durations.map((d) => (
              <button key={d} type="button" data-ranked={isRanked(d) ? "" : undefined} aria-pressed={d === g.duration} onClick={() => g.setDuration(d)}>
                {d}s
              </button>
            ))}
          </div>
          <p className="rush-ranked" data-ranked={g.ranked}>
            {g.ranked ? "Ranked: counts for this week's leaderboard." : "Practice: not ranked. Only 30-second runs count."}
          </p>
          <button type="button" onClick={g.restart}>
            Restart
          </button>
        </div>
        <div className="rush-quiet rush-foot">
          <p>
            <Link href="/leaderboard#rush">This week&apos;s leaderboard</Link>
          </p>
          <p className="muted rush-hint">
            <span className="rush-keys-only">Tab or Esc restarts.</span>
            <span className="rush-touch-only">On a phone, tap the words to bring up the keyboard.</span>
          </p>
        </div>
      </div>
    </main>
  );
}
