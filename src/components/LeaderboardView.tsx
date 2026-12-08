"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Board } from "@/app/api/leaderboard/route";
import { readClipboard } from "@/lib/games/clipboard";
import { GAMES, MAX_TEXT, type Game } from "@/lib/games/parse";

/** The leaderboard's tabs: the three pasted games, then the dashboard's own game, which is ranked by the week. */
export const BOARDS: { id: Board["game"]; label: string }[] = [...GAMES, { id: "stack", label: "42 Stack" }];
type BoardGame = Board["game"];

/** One game's board for one puzzle (or one week of 42 Stack): rank, who, score. */
export function BoardTable({ board }: { board: Board }) {
  if (board.puzzle === null) return <p className="muted">Nobody has posted a score for this game yet.</p>;
  if (!board.entries.length) {
    const current = board.puzzle === board.today;
    if (board.game === "stack") return <p className="muted">{current ? "Nobody has played this week yet." : "Nobody played that week."}</p>;
    return <p className="muted">{current ? "Nobody has posted today yet." : "Nobody posted for this puzzle."}</p>;
  }
  return (
    <ol className="board">
      {board.entries.map((e) => (
        <li key={e.login} className={e.mine ? "board-mine" : undefined}>
          <span className="board-rank">{e.rank}</span>
          <Link href={`/u/${e.login}`}>{e.login}</Link>
          {e.hard && <span className="tag">hard</span>}
          <span className="board-score">{e.label}</span>
        </li>
      ))}
    </ol>
  );
}

/** Earlier / later puzzle buttons. "Later" stops at today's puzzle. */
function Pager({ board, go }: { board: Board; go: (puzzle: number | null) => void }) {
  if (board.puzzle === null) return null;
  const puzzle = board.puzzle;
  const atLatest = board.today !== null && puzzle >= board.today;
  return (
    <p className="board-pager">
      <button type="button" onClick={() => go(puzzle - 1)} disabled={puzzle <= 1}>
        ‹ Earlier
      </button>
      <span>
        {board.title}
        {puzzle === board.today ? (board.game === "stack" ? " (this week)" : " (today)") : ""}
      </span>
      <button type="button" onClick={() => go(puzzle + 1 === board.today ? null : puzzle + 1)} disabled={atLatest}>
        Later ›
      </button>
    </p>
  );
}

type Note = { kind: "ok" | "error"; text: string };

/** The leaderboard page: paste a game's share text, see everyone's score for that day's puzzle. */
export function LeaderboardView({ initial = "wordle" }: { initial?: BoardGame }) {
  const [game, setGame] = useState<BoardGame>(initial);
  const [puzzle, setPuzzle] = useState<number | null>(null); // null = today's
  const [board, setBoard] = useState<Board | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const [note, setNote] = useState<Note | null>(null);

  const load = useCallback(async (which: BoardGame, number: number | null) => {
    try {
      const res = await fetch(`/api/leaderboard?game=${which}${number ? `&puzzle=${number}` : ""}`, { cache: "no-store" });
      const body = await res.json();
      if (res.status === 401) return window.location.assign("/signin");
      if (!res.ok) throw new Error(body?.error?.message);
      setBoard(body as Board);
      setLoadError(null);
    } catch (err) {
      setBoard(null);
      setLoadError((err instanceof Error && err.message) || "Can't reach the server. Check your connection.");
    }
  }, []);

  useEffect(() => {
    load(game, puzzle);
  }, [game, puzzle, load]);

  const show = (which: BoardGame, number: number | null) => {
    setBoard(null);
    setGame(which);
    setPuzzle(number);
  };

  /** One press: take what the game's Share button copied and post it. */
  async function pasteAndPost() {
    setNote(null);
    const copied = await readClipboard(navigator.clipboard);
    if (!copied.ok) return setNote({ kind: "error", text: copied.message });
    setText(copied.text.slice(0, MAX_TEXT));
    await send(copied.text);
  }

  function post(event: React.FormEvent) {
    event.preventDefault();
    return send(text);
  }

  async function send(shareText: string) {
    setPosting(true);
    setNote(null);
    try {
      const res = await fetch("/api/leaderboard", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: shareText }) });
      const body = await res.json();
      if (res.status === 401) return window.location.assign("/signin");
      if (!res.ok) return setNote({ kind: "error", text: body?.error?.message ?? "That could not be posted." });
      const posted = body as { game: Game; puzzle: number };
      const label = GAMES.find((g) => g.id === posted.game)?.label ?? posted.game;
      setNote({ kind: "ok", text: `Posted your ${label} #${posted.puzzle} score.` });
      setText("");
      if (posted.game === game && puzzle === null) load(game, null);
      else show(posted.game, null);
    } catch {
      setNote({ kind: "error", text: "Can't reach the server. Check your connection." });
    } finally {
      setPosting(false);
    }
  }

  return (
    <main className="stack leaderboard-page">
      <Link href="/">← Back</Link>
      <section className="card">
        <h2>Post your score</h2>
        <form className="paste" onSubmit={post}>
          <p className="paste-how">Finish today&apos;s Wordle, Krillion or Contexto and press the game&apos;s Share button. Then:</p>
          <div className="paste-foot">
            <button type="button" className="primary" onClick={pasteAndPost} disabled={posting}>
              {posting ? "Posting…" : "Paste and post"}
            </button>
          </div>
          <label htmlFor="share-text" className="muted">
            Or paste it here yourself:
          </label>
          <textarea id="share-text" rows={4} maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} placeholder="Wordle 1,234 3/6" />
          <div className="paste-foot">
            <button type="submit" disabled={posting || !text.trim()}>
              Post
            </button>
            {note && (
              <span className={note.kind === "error" ? "error" : "registered"} role="status">
                {note.text}
              </span>
            )}
          </div>
        </form>
      </section>
      <section className="card">
        <div className="map-head">
          <h2>Leaderboard</h2>
          <div className="tabs" role="tablist">
            {BOARDS.map((g) => (
              <button key={g.id} type="button" role="tab" aria-selected={g.id === game} className={g.id === game ? "tab on" : "tab"} onClick={() => show(g.id, null)}>
                {g.label}
              </button>
            ))}
          </div>
        </div>
        {loadError && <p className="error">{loadError}</p>}
        {!board && !loadError && <p className="muted">Loading…</p>}
        {board && (
          <>
            <Pager board={board} go={(n) => show(game, n)} />
            <BoardTable board={board} />
            {board.game === "stack" && (
              <p className="board-note">
                <Link href="/stack">Play 42 Stack →</Link> <span className="muted">Best score of the week counts. A new week starts Monday 08:00.</span>
              </p>
            )}
          </>
        )}
      </section>
    </main>
  );
}
