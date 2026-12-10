"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentPropsWithRef } from "react";
import {
  DEFAULT_DURATION, DURATIONS, applyInput, inputValue, isRanked, keyAction, letters, newRush, passage, passageLength, press, stats, tick, timeLeft,
  type Duration, type Letter, type Rush, type RushStats,
} from "@/lib/rush/engine";

export type RushStatus = "ready" | "running" | "finished";
/**
 * Where the finished run's score is: being sent, saved (with the week's best), not saved and why, or a practice
 * run (15 or 60 seconds), which is never sent.
 */
export type RushSave =
  | { kind: "saving" }
  | { kind: "ok"; best: number; improved: boolean }
  | { kind: "error"; message: string }
  | { kind: "practice" };

const TICK_MS = 100;
const fresh = (duration: Duration, seed: number) => newRush(passage(seed, passageLength(duration)), duration);
const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * Moulinette Rush's state, for any look: the passage letter by letter, where the caret is, the clock, live and
 * final numbers, and saving the result. It listens for keys on the whole page itself (ignoring form fields such
 * as the header's search box); `type` is there for anything else that wants to feed it keys.
 *
 * For phones, spread `inputProps` onto a visually hidden <input> and call `focus()` when the passage is tapped:
 * the field holds the word being typed and its changes are played as keys (see applyInput). Keys pressed while
 * the field has focus are typed through it only, so a desktop keyboard never types twice.
 */
export function useRush() {
  const [duration, setDurationState] = useState<Duration>(DEFAULT_DURATION);
  // The first render uses a fixed passage so the server and the browser draw the same thing; a random one replaces it on mount.
  const [rush, setRush] = useState<Rush>(() => fresh(DEFAULT_DURATION, 0));
  const [now, setNow] = useState(0);
  const [save, setSave] = useState<RushSave | null>(null);
  const runId = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  const status: RushStatus = rush.endedAt !== null ? "finished" : rush.startedAt !== null ? "running" : "ready";

  const start = useCallback((d: Duration) => {
    runId.current++;
    setSave(null);
    setNow(0);
    setRush(fresh(d, randomSeed()));
  }, []);
  const restart = useCallback(() => start(duration), [start, duration]);
  /** Choose 15, 30 or 60 seconds. It starts a new run. */
  const setDuration = useCallback(
    (d: Duration) => {
      setDurationState(d);
      start(d);
    },
    [start],
  );
  /** Feed one key: a character, " " or "Backspace". */
  const type = useCallback((key: string) => {
    const at = Date.now();
    setNow(at);
    setRush((r) => press(r, key, at));
  }, []);

  /** The hidden field's new value, from a phone keyboard (or a desktop one while it has focus). */
  const onInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const at = Date.now();
    setNow(at);
    setRush((r) => applyInput(r, value, at));
  }, []);
  /** Bring up the phone keyboard: focus the hidden field. Call it when the passage is tapped. */
  const focus = useCallback(() => inputRef.current?.focus({ preventScroll: true }), []);

  useEffect(() => start(DEFAULT_DURATION), [start]);

  // The clock, while running: moves the time on and ends the run when it is up.
  const running = status === "running";
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      setRush((r) => tick(r, at));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  // Keys, anywhere on the page.
  const begun = status !== "ready";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const ownInput = !!t && t === inputRef.current;
      const inField = !ownInput && !!t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      const action = keyAction({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, inField, ownInput }, begun);
      if (action === "ignore") return;
      e.preventDefault(); // the space would scroll the page or press a focused button
      if (action === "restart") restart();
      else type(e.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [begun, restart, type]);

  const finalStats = useMemo(() => (rush.endedAt === null ? null : stats(rush, rush.endedAt)), [rush]);
  const ranked = isRanked(rush.duration);

  // When the run ends, send its counts once. Who played is known from the sign-in; the server works out the score.
  useEffect(() => {
    if (!finalStats || finalStats.keystrokes === 0 || !isRanked(rush.duration)) return; // practice runs are never sent
    const id = runId.current;
    const body = { duration: rush.duration, chars: finalStats.chars, keystrokes: finalStats.keystrokes, correct: finalStats.correct };
    setSave({ kind: "saving" });
    (async () => {
      try {
        const res = await fetch("/api/rush/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const answer = await res.json().catch(() => null);
        if (res.status === 401) return window.location.assign("/signin");
        if (id !== runId.current) return; // a new run has started since
        if (!res.ok) return setSave({ kind: "error", message: answer?.error?.message ?? "Your score was not saved." });
        setSave({ kind: "ok", best: Number(answer.best), improved: Boolean(answer.improved) });
      } catch {
        if (id === runId.current) setSave({ kind: "error", message: "Can't reach the server." });
      }
    })();
  }, [finalStats, rush.duration]);

  const shownLetters: Letter[][] = useMemo(() => letters(rush), [rush]);
  const live: RushStats = finalStats ?? stats(rush, now);
  const msLeft = status === "running" ? timeLeft(rush, now) : timeLeft(rush, 0);
  const shownSave: RushSave | null = !ranked && finalStats ? { kind: "practice" } : save;

  return {
    status,
    duration,
    durations: DURATIONS,
    setDuration,
    /** The passage, and each word's letters with how they were typed. */
    words: rush.words,
    letters: shownLetters,
    /** The caret: the word being typed, and how many letters of it are typed (it sits before letter `charIndex`). */
    wordIndex: rush.index,
    charIndex: rush.typed[rush.index]?.length ?? 0,
    /** Whole seconds left, counting down from the duration; `msLeft` for a smoother bar. */
    timeLeft: Math.ceil(msLeft / 1000),
    msLeft,
    /** Numbers so far while running; the final numbers once finished. */
    live,
    /** The final numbers, once the run is over; null before. */
    result: finalStats,
    /** Whether this run counts for the leaderboard: only 30-second runs do. */
    ranked,
    /** Null until a run ends; "practice" for a finished 15 or 60-second run. */
    save: shownSave,
    type,
    restart,
    /** Spread onto a visually hidden <input>, for phone keyboards. */
    inputProps: {
      ref: inputRef,
      type: "text",
      value: inputValue(rush),
      onChange: onInputChange,
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
      "aria-label": "Type the passage",
      autoComplete: "off",
      autoCorrect: "off",
      autoCapitalize: "none",
      spellCheck: false,
    } satisfies ComponentPropsWithRef<"input">,
    focus,
    /** Whether the hidden field has focus (the phone keyboard is up, or desktop keys go through it). */
    focused,
  };
}

export type RushGameState = ReturnType<typeof useRush>;
