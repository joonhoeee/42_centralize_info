"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Board, BoardEntry } from "@/app/api/leaderboard/route";
import { Avatar } from "@/components/Avatar";
import { BOARDS, OWN_GAMES, type BoardGame } from "@/lib/games/boards";
import { readClipboard } from "@/lib/games/clipboard";
import { GAMES, MAX_TEXT, type Game } from "@/lib/games/parse";
import { QUICK_LINKS } from "@/lib/links";

/** A card's title links to the game: our own games in the app, the pasted ones on their own sites (new tab). */
function GameTitle({ game, label }: { game: BoardGame; label: string }) {
  const own = OWN_GAMES[game];
  if (own) return <Link href={own.href}>{label}</Link>;
  const site = QUICK_LINKS.find((l) => l.group === "games" && l.label === label)?.href;
  if (!site) return <>{label}</>;
  return (
    <a href={site} target="_blank" rel="noopener noreferrer">
      {label}
      <span aria-hidden="true"> ↗</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** One game's board for one puzzle (or one week of 42 Stack): rank, who (their profile picture), score. */
export function BoardTable({ board }: { board: Board }) {
  if ((board.game === "chess" || board.game === "xiangqi") && !board.entries.length) return <p className="muted">Nobody has played a rated game yet.</p>;
  if (board.puzzle === null) return <p className="muted">Nobody has posted a score for this game yet.</p>;
  if (!board.entries.length) {
    const current = board.puzzle === board.today;
    if (OWN_GAMES[board.game]) return <p className="muted">{current ? "Nobody has played this week yet." : "Nobody played that week."}</p>;
    return <p className="muted">{current ? "Nobody has posted today yet." : "Nobody posted for this puzzle."}</p>;
  }
  const top = board.entries.slice(0, 3);
  const rest = board.entries.slice(3);
  return (
    <>
      <Podium entries={top} />
      {rest.length > 0 && (
        <ol className="board" aria-label="Everyone else">
          {rest.map((e) => (
            <li key={e.login} className={e.mine ? "board-mine" : undefined}>
              <span className="board-rank" data-medal={medal(e.rank)}>
                {e.rank}
              </span>
              <Link href={`/u/${e.login}`} className="board-pic" title={e.login} aria-label={e.login}>
                <Avatar photo={e.photo} login={e.login} size={28} />
              </Link>
              {e.mine && <span className="sr-only">(you)</span>}
              {e.hard && <span className="tag">hard</span>}
              <span className="board-score">{e.label}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** Gold, silver or bronze for ranks 1 to 3. Ties share a rank, so two students can share a medal. */
const medal = (rank: number) => (rank <= 3 ? (["gold", "silver", "bronze"] as const)[rank - 1] : undefined);

/**
 * The first three on a night-cluster screen, standing on keycap plinths: second on the left, first in the
 * middle, third on the right. The list itself stays in rank order, so screen readers and Tab go 1, 2, 3.
 * Long scores (chess) are split at their dots: the first part is the number, the rest quieter pieces that wrap whole.
 */
function Podium({ entries }: { entries: BoardEntry[] }) {
  return (
    <ol className="podium" aria-label="Top three">
      {entries.map((e, i) => {
        const [score, ...more] = e.label.split(" · ");
        return (
          <li key={e.login} className="podium-spot" data-slot={i + 1} data-medal={medal(e.rank)} data-mine={e.mine || undefined}>
            <span className="podium-plinth">
              <span className="sr-only">Rank </span>
              {e.rank}
            </span>
            <Link href={`/u/${e.login}`} className="podium-pic" title={e.login} aria-label={e.login}>
              <Avatar photo={e.photo} login={e.login} size={e.rank === 1 ? 56 : 44} />
            </Link>
            {e.mine && <span className="podium-you">you</span>}
            <span className="podium-score">{score}</span>
            {(more.length > 0 || e.hard) && (
              <span className="podium-more">
                {more.map((part) => (
                  <span key={part}>{part}</span>
                ))}
                {e.hard && <span className="tag">hard</span>}
              </span>
            )}
          </li>
        );
      })}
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
        {puzzle === board.today ? (OWN_GAMES[board.game] ? " (this week)" : " (today)") : ""}
      </span>
      <button type="button" onClick={() => go(puzzle + 1 === board.today ? null : puzzle + 1)} disabled={atLatest}>
        Later ›
      </button>
    </p>
  );
}

/** One game's card: its own board, with its own earlier / later buttons. `refresh` changes when a score is posted. */
export function BoardCard({ game, label, refresh }: { game: BoardGame; label: string; refresh: number }) {
  const [puzzle, setPuzzle] = useState<number | null>(null); // null = today's puzzle, or this week
  const [board, setBoard] = useState<Board | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const res = await fetch(`/api/leaderboard?game=${game}${puzzle ? `&puzzle=${puzzle}` : ""}`, { cache: "no-store" });
        const body = await res.json();
        if (res.status === 401) return window.location.assign("/signin");
        if (!res.ok) throw new Error(body?.error?.message);
        if (!current) return;
        setBoard(body as Board);
        setLoadError(null);
      } catch (err) {
        if (!current) return;
        setBoard(null);
        setLoadError((err instanceof Error && err.message) || "Can't reach the server. Check your connection.");
      }
    })();
    return () => {
      current = false;
    };
  }, [game, puzzle, refresh]);

  return (
    <section className="card board-card" id={game}>
      <h2 className="board-title">
        <GameTitle game={game} label={label} />
      </h2>
      {loadError && <p className="error">{loadError}</p>}
      {!board && !loadError && <p className="muted">Loading…</p>}
      {board && (
        <>
          <Pager board={board} go={setPuzzle} />
          <BoardTable board={board} />
        </>
      )}
      {OWN_GAMES[game] && (
        <p className="board-note">
          <Link href={OWN_GAMES[game].href}>Play {OWN_GAMES[game].label} →</Link>{" "}
          <span className="muted">{OWN_GAMES[game].note}</span>
        </p>
      )}
    </section>
  );
}

type Note = { kind: "ok" | "error"; text: string };

/** The leaderboard page: paste a game's share text at the top, and every game's board in a card of its own below. */
export function LeaderboardView() {
  const [refresh, setRefresh] = useState(0);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const [note, setNote] = useState<Note | null>(null);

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
      setRefresh((n) => n + 1);
    } catch {
      setNote({ kind: "error", text: "Can't reach the server. Check your connection." });
    } finally {
      setPosting(false);
    }
  }

  return (
    <main className="stack leaderboard-page">
      <section className="card">
        <h2>Post your score</h2>
        <form className="paste" onSubmit={post}>
          <p className="paste-how">Finish today&apos;s Wordle, Krillion, Contexto, Connections or Poopdle and press the game&apos;s Share button. Then:</p>
          <div className="paste-foot">
            <button type="button" className="primary" onClick={pasteAndPost} disabled={posting}>
              {posting ? "Posting…" : "Paste and post"}
            </button>
          </div>
          <label htmlFor="share-text" className="muted">
            Or paste it here yourself:
          </label>
          <textarea id="share-text" rows={3} maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} placeholder="Wordle 1,234 3/6" />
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
      <div className="boards">
        {BOARDS.map((b) => (
          <BoardCard key={b.id} game={b.id} label={b.label} refresh={refresh} />
        ))}
      </div>
    </main>
  );
}
