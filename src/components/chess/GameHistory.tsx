"use client";

import { useEffect, useMemo, useState } from "react";
import type { HistoryList } from "@/app/api/chess/history/route";
import { openingName } from "@/lib/chess/analysis";
import type { EndReason } from "@/lib/chess/game";
import { recordOf, type HistoryEntry } from "@/lib/chess/history";
import { LEVELS } from "@/lib/chess/levels";
import { CopyPgnButton } from "./Board";
import { useOpenings } from "./GameReview";
import { CHESS_KIT, useKit, type GameKit } from "./kit";

const REASON: Record<EndReason, string> = {
  checkmate: "Checkmate",
  resign: "Resignation",
  timeout: "On time",
  stalemate: "Stalemate",
  repetition: "Repetition",
  "fifty-moves": "50-move rule",
  material: "Insufficient material",
  "timeout-vs-material": "Time, but no mating material",
  agreement: "Draw agreed",
  abandoned: "Opponent left",
  "perpetual-check": "Perpetual check",
  "no-capture": "60 moves without a capture",
};
const OUTCOME = { win: "Win", loss: "Loss", draw: "Draw" } as const;

type Filter = "all" | "live" | "computer";

/** The game as PGN (or the kit's own game text), with its real date and result. */
export function historyPgn(g: HistoryEntry, kit: GameKit = CHESS_KIT): string {
  const winner = g.outcome === "draw" ? null : g.outcome === "win" ? g.you : g.you === "w" ? "b" : "w";
  return kit.gameText(g.moves, {
    event: g.kind === "computer" ? "vs Computer" : `${g.time} ${g.rated ? "rated" : "casual"} game`,
    white: g.white,
    black: g.black,
    winner,
    date: new Date(g.endedAt),
  });
}

/** Your finished games, newest first, each with a review and its PGN. */
export function GameHistory({ onReview, onBack }: { onReview(g: HistoryEntry): void; onBack(): void }) {
  const [games, setGames] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const kit = useKit();
  const chessOpenings = useOpenings(kit.name === "chess");
  const openings = kit.name === "chess" ? chessOpenings : null;

  useEffect(() => {
    let current = true;
    fetch(`${kit.api}/history`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return window.location.assign("/signin");
        const body = await res.json();
        if (!current) return;
        if (!res.ok) return setError(body?.error?.message ?? "Can't load your games.");
        setGames((body as HistoryList).games);
      })
      .catch(() => current && setError("Can't reach the server. Check your connection."));
    return () => {
      current = false;
    };
  }, [kit.api]);

  const shown = useMemo(() => (games ?? []).filter((g) => filter === "all" || g.kind === filter), [games, filter]);
  const record = recordOf(shown);

  return (
    <section className="chess-lobbies chess-history">
      <h1>Your games</h1>
      <div className="tabs" role="tablist">
        {(["all", "live", "computer"] as Filter[]).map((f) => (
          <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>
            {f === "all" ? "All" : f === "live" ? "vs Players" : "vs Computer"}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {!games && !error && <p className="muted">Loading your games…</p>}
      {games && (
        <p className="chess-history-record">
          <span className="win">{record.win} won</span> · <span className="draw">{record.draw} drawn</span> · <span className="loss">{record.loss} lost</span>
        </p>
      )}
      {games && shown.length === 0 && <p className="muted">No finished games here yet. Games are kept here once they end.</p>}
      {shown.length > 0 && (
        <ul className="chess-history-list">
          {shown.map((g) => {
            const opponent = g.you === "w" ? g.black : g.white;
            const opening = openings ? openingName(g.moves, openings) : null;
            return (
              <li key={g.kind + g.id}>
                <span className={`chess-history-outcome ${g.outcome}`}>{OUTCOME[g.outcome]}</span>
                <div className="chess-history-main">
                  <p>
                    <span className={`chess-dot ${g.you}${kit.name === "xiangqi" ? " xq" : ""}`} aria-label={`You played ${kit.sides[g.you]}`} />{" "}
                    <b>vs {g.kind === "computer" ? `Computer · ${LEVELS[g.level!].label}` : opponent}</b>
                    {g.kind === "live" && (
                      <span className="muted">
                        {" "}
                        · {g.time} · {g.rated ? "Rated" : "Casual"}
                        {g.rated && g.ratingChange != null && ` (${g.ratingChange > 0 ? "+" : ""}${g.ratingChange})`}
                      </span>
                    )}
                  </p>
                  <p className="muted">
                    {REASON[g.reason]} · {Math.ceil(g.moves.length / 2)} moves · {new Date(g.endedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                    {opening && ` · ${opening.replace(/^[A-E]\d\d /, "")}`}
                  </p>
                </div>
                <p className="chess-actions">
                  <button type="button" className="primary" onClick={() => onReview(g)}>
                    Review
                  </button>
                  <CopyPgnButton label={kit.copyLabel} pgn={() => historyPgn(g, kit)} />
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="link" onClick={onBack}>
        ‹ Back
      </button>
    </section>
  );
}
