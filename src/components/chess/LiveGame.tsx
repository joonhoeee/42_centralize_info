"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameAction } from "@/app/api/chess/games/[id]/route";
import type { EndReason } from "@/lib/chess/game";
import { TIME_CONTROLS, type Side } from "@/lib/chess/settings";
import type { GameView, PlayerView } from "@/lib/chess/view";
import { CopyPgnButton } from "./Board";
import { GameReview } from "./GameReview";
import { useKit, type GameKit } from "./kit";

/** "1:05", or "0:09.4" under ten seconds. */
export function clockText(ms: number): string {
  const t = Math.max(0, ms);
  if (t < 10_000) return `0:0${Math.floor(t / 1000)}.${Math.floor((t % 1000) / 100)}`;
  const s = Math.floor(t / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const REASONS: Record<EndReason, string> = {
  checkmate: "by checkmate",
  resign: "by resignation",
  timeout: "on time",
  stalemate: "Stalemate",
  repetition: "Threefold repetition",
  "fifty-moves": "Fifty-move rule",
  material: "Neither side can checkmate",
  "timeout-vs-material": "Time ran out, but the other side can't checkmate",
  agreement: "Draw agreed",
  abandoned: "The other player left",
  "perpetual-check": "by perpetual check (the checking side loses)",
  "no-capture": "60 moves each without a capture",
};

function resultLine(v: GameView, kit: GameKit): string {
  if (v.status === "aborted") return "Game aborted: a first move wasn't made in time. No rating change.";
  if (v.status === "cancelled") return "This lobby was closed.";
  if (!v.result) return "";
  const { winner, reason } = v.result;
  if (!winner) return `Draw. ${REASONS[reason]}.`;
  const who = winner === v.you ? "You win" : v.you ? "You lose" : `${kit.sides[winner]} wins`;
  return `${who} ${REASONS[reason]}.`;
}

function signed(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

/** The answer to show: `incoming`, unless the page already shows a newer one (a poll sent before a move can arrive after it). */
export function keepNewest(current: GameView | null, incoming: GameView): GameView {
  return current && current.version > incoming.version ? current : incoming;
}

const POLL_MS = 1000;
const HIDDEN_POLL_MS = 5000;

/**
 * A live game against another player. The server keeps the game; this page checks in about once a second.
 * `onReview` replaces the built-in chess review (Chinese chess has its own).
 */
export function LiveGame({ id, login, onExit, onReview }: { id: string; login: string; onExit(): void; onReview?(moves: string[], you: Side): void }) {
  const kit = useKit();
  const [view, setView] = useState<GameView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  /** The moves being reviewed, copied once so later polls don't restart the analysis. */
  const [reviewing, setReviewing] = useState<string[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const received = useRef<{ at: number; serverNow: number } | null>(null);

  const accept = useCallback((v: GameView) => {
    setView((current) => {
      const shown = keepNewest(current, v);
      if (shown === v) received.current = { at: Date.now(), serverNow: v.serverNow };
      return shown;
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${kit.api}/games/${id}`, { cache: "no-store" });
      if (res.status === 401) return window.location.assign("/signin");
      const body = await res.json();
      if (!res.ok) return setError(body?.error?.message ?? "Can't load this game.");
      accept(body as GameView);
      setError(null);
    } catch {
      setError("Can't reach the server. Check your connection.");
    }
  }, [id, accept, kit.api]);

  const live = !view || view.status === "playing" || view.status === "waiting";
  useEffect(() => {
    if (!live) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      await load();
      if (!stopped) timer = setTimeout(tick, document.hidden ? HIDDEN_POLL_MS : POLL_MS);
    };
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [load, live]);

  useEffect(() => {
    if (!view?.clocks || view.status !== "playing") return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [view?.clocks, view?.status]);

  const send = async (action: GameAction) => {
    setSending(true);
    try {
      const res = await fetch(`${kit.api}/games/${id}`, { method: "POST", body: JSON.stringify(action) });
      const body = await res.json();
      if (res.ok) {
        accept(body as GameView);
        setError(null);
      } else {
        setError(body?.error?.message ?? "That didn't work.");
        if (res.status === 409) await load();
      }
    } catch {
      setError("Can't reach the server. Check your connection.");
    } finally {
      setSending(false);
    }
  };

  if (!view) return <section className="card chess-game">{error ? <p className="error">{error}</p> : <p className="muted">Loading the game…</p>}</section>;

  const { fen, lastMove, turn, inCheck } = kit.position(view.moves);
  const { Board, MoveList } = kit;
  const playing = view.status === "playing";
  const you = view.you ?? "w";
  const opp: Side = you === "w" ? "b" : "w";
  // Clocks as of now: the server's value, minus the time since it was sent, for the side to move.
  const clock = (s: Side) => {
    if (!view.clocks) return null;
    const left = view.clocks[s];
    if (!playing || s !== turn || view.moves.length < 2 || !received.current) return left;
    return left - (now - received.current.at);
  };
  const offerToMe = view.offer && view.offer.by !== view.you;
  const control = TIME_CONTROLS.find((t) => t.id === view.settings.time)!;

  if (reviewing && !playing)
    return <GameReview moves={reviewing} white={view.white?.login ?? kit.sides.w} black={view.black?.login ?? kit.sides.b} orientation={you} onClose={() => setReviewing(null)} />;

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        <PlayerBar fen={fen} player={opp === "w" ? view.white : view.black} side={opp} clock={clock(opp)} active={playing && turn === opp} change={view.ratingChange?.[opp]} />
        <Board fen={fen} orientation={you} movable={playing && view.you === turn && !sending} lastMove={lastMove} onMove={(uci) => send({ action: "move", uci, ply: view.moves.length })} />
        <PlayerBar fen={fen} player={you === "w" ? view.white : view.black} side={you} clock={clock(you)} active={playing && turn === you} change={view.ratingChange?.[you]} />
      </div>
      <div className="chess-side">
        <h2>
          {control.label} · {view.settings.rated ? "Rated" : "Casual"}
          {view.settings.takebacks ? " · Takebacks on" : ""}
        </h2>
        {playing ? (
          <p className="muted" role="status">
            {view.moves.length < 2 && view.you === turn
              ? "Make your first move within 30 seconds, or the game is called off."
              : view.you === turn
                ? inCheck
                  ? "Check! Your move."
                  : "Your move."
                : "Waiting for your opponent…"}
          </p>
        ) : (
          <p className="chess-result" role="status">
            {resultLine(view, kit)}
          </p>
        )}
        {error && <p className="error">{error}</p>}
        {playing && offerToMe && (
          <div className="chess-offer" role="alert">
            <p>{view.offer!.kind === "draw" ? "Your opponent offers a draw." : "Your opponent asks to take back their last move."}</p>
            <button type="button" className="primary" disabled={sending} onClick={() => send({ action: "answer", accept: true })}>
              Accept
            </button>{" "}
            <button type="button" disabled={sending} onClick={() => send({ action: "answer", accept: false })}>
              Decline
            </button>
          </div>
        )}
        {playing && view.offer && !offerToMe && <p className="muted">{view.offer.kind === "draw" ? "You offered a draw." : "You asked for a takeback."} Waiting for an answer…</p>}
        {playing && view.canClaim && (
          <p className="chess-offer">
            Your opponent has been gone for over 90 seconds.{" "}
            <button type="button" className="primary" disabled={sending} onClick={() => send({ action: "claim" })}>
              Claim the win
            </button>
          </p>
        )}
        <MoveList moves={view.moves} />
        <p className="chess-actions">
          {playing && view.you && (
            <>
              <button
                type="button"
                disabled={sending}
                onClick={() => {
                  if (window.confirm("Resign this game?")) send({ action: "resign" });
                }}
              >
                Resign
              </button>
              <button type="button" disabled={sending || Boolean(view.offer)} onClick={() => send({ action: "offer", kind: "draw" })}>
                Offer draw
              </button>
              {view.settings.takebacks && (
                <button type="button" disabled={sending || Boolean(view.offer) || view.moves.length === 0} onClick={() => send({ action: "offer", kind: "takeback" })}>
                  Ask takeback
                </button>
              )}
            </>
          )}
          {view.status === "over" && view.moves.length > 0 && (
            <button type="button" onClick={() => (onReview ? onReview([...view.moves], you) : setReviewing([...view.moves]))}>
              Review game
            </button>
          )}
          <CopyPgnButton
            label={kit.copyLabel}
            pgn={() =>
              kit.gameText(view.moves, {
                event: `${control.label} ${view.settings.rated ? "rated" : "casual"} game`,
                white: view.white?.login ?? "?",
                black: view.black?.login ?? "?",
                winner: view.result ? view.result.winner : undefined,
              })
            }
          />
          {!playing && (
            <button type="button" className="primary" onClick={onExit}>
              Back to {kit.title}
            </button>
          )}
        </p>
        {!view.you && <p className="muted">Signed in as {login}; you&apos;re not playing in this game.</p>}
      </div>
    </section>
  );
}

function PlayerBar({ fen, player, side, clock, active, change }: { fen: string; player: PlayerView | null; side: Side; clock: number | null; active: boolean; change?: number }) {
  const { Captured, name } = useKit();
  return (
    <div className={`chess-player${active ? " active" : ""}`}>
      <span className={`chess-dot ${side}${name === "xiangqi" ? " xq" : ""}`} aria-hidden />
      <span className="chess-name">{player?.login ?? "…"}</span>
      {player && (
        <span className="muted">
          {player.rating}
          {player.provisional ? "?" : ""}
          {change !== undefined && ` (${signed(change)})`}
        </span>
      )}
      <Captured fen={fen} side={side} />
      {clock !== null && <span className={`chess-clock${clock < 10_000 ? " low" : ""}`}>{clockText(clock)}</span>}
    </div>
  );
}
