"use client";

import { useEffect, useRef, useState } from "react";
import { CopyPgnButton } from "@/components/chess/Board";
import { newGameId } from "@/components/chess/ComputerGame";
import { LEVELS, isLevel, type Level } from "@/lib/chess/levels";
import type { Side } from "@/lib/chess/settings";
import { createXqEngine, engineSupported, type XqEngine } from "@/lib/xiangqi/engine";
import { toRecord, xqResult } from "@/lib/xiangqi/record";
import type { Game, XqEnd } from "@/lib/xiangqi/rules";
import { XiangqiBoard, XqCaptured, XqMoveList, xqPositionAfter } from "./XiangqiBoard";

const SAVE_KEY = "xiangqi:computer";
export type SavedXqGame = { level: Level; side: Side; moves: string[]; resigned?: boolean; id?: string; recorded?: boolean };

export function loadXqGame(): SavedXqGame | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
    if (!raw || !isLevel(raw.level) || (raw.side !== "w" && raw.side !== "b") || !Array.isArray(raw.moves)) return null;
    xqPositionAfter(raw.moves); // throws on a damaged list
    return raw as SavedXqGame;
  } catch {
    return null;
  }
}
function saveXqGame(g: SavedXqGame | null) {
  try {
    if (g) localStorage.setItem(SAVE_KEY, JSON.stringify(g));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    // storage blocked: the game simply isn't kept
  }
}

/** How a game ended, in words, from the player's side. */
export function xqEndText(end: XqEnd, you: Side | null, sides = { w: "Red", b: "Black" }): string {
  const who = end.winner === null ? "" : you === null ? `${sides[end.winner]} wins` : end.winner === you ? "You win" : "You lose";
  switch (end.reason) {
    case "checkmate":
      return `Checkmate. ${who}${who === "You win" ? "!" : "."}`;
    case "stalemate":
      return `No legal moves left — in Chinese chess that loses. ${who}.`;
    case "perpetual-check":
      return `Perpetual check: the side that kept checking loses. ${who}.`;
    case "repetition":
      return "The same position came up three times. It's a draw.";
    case "material":
      return "Neither side has a piece that can attack. It's a draw.";
    case "no-capture":
      return "60 moves each without a capture. It's a draw.";
  }
}

function resultOf(g: SavedXqGame, game: Game): { text: string; winner: Side | null } | null {
  if (g.resigned) return { text: "You resigned. The computer wins.", winner: g.side === "w" ? "b" : "w" };
  const end = game.end();
  if (!end) return null;
  return { text: xqEndText(end, g.side).replace("You lose", "The computer wins"), winner: end.winner };
}

/** A game against Fairy-Stockfish, run in this browser. No clock, not rated. Finished games go to the history. */
export function XqComputerGame({ initial, onExit, onReview }: { initial: SavedXqGame; onExit(): void; onReview(moves: string[]): void }) {
  const [game, setGame] = useState<SavedXqGame>(() => ({ ...initial, id: initial.id ?? newGameId() }));
  const [thinking, setThinking] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const engine = useRef<XqEngine | null>(null);
  const { fen, lastMove, game: played } = xqPositionAfter(game.moves);
  const result = resultOf(game, played);
  const computerToMove = !result && played.turn !== game.side;
  const computerSide: Side = game.side === "w" ? "b" : "w";

  useEffect(() => {
    if (!engineSupported()) {
      setEngineError("This browser can't run the computer here. Try reloading the page, or use Chrome, Edge or Firefox.");
      return;
    }
    engine.current = createXqEngine();
    return () => engine.current?.quit();
  }, []);

  useEffect(() => saveXqGame(game), [game]);

  const finished = Boolean(result) && game.moves.length > 0 && !game.recorded;
  useEffect(() => {
    if (!finished) return;
    let current = true;
    fetch("/api/xiangqi/history", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: game.id, level: game.level, side: game.side, moves: game.moves, resigned: Boolean(game.resigned) }),
    })
      .then((res) => {
        if (res.ok && current) setGame((g) => ({ ...g, recorded: true }));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [finished, game.id, game.level, game.side, game.moves, game.resigned]);

  useEffect(() => {
    if (!computerToMove || !engine.current) return;
    let current = true;
    setThinking(true);
    const pause = new Promise((r) => setTimeout(r, 500));
    Promise.all([engine.current.bestMove(fen, game.level), pause])
      .then(([uci]) => {
        if (!current) return;
        if (!uci) return setEngineError("The computer couldn't find a move. Try reloading the page.");
        setGame((g) => ({ ...g, moves: [...g.moves, uci] }));
      })
      .catch(() => current && setEngineError("The computer couldn't start. Try reloading the page."))
      .finally(() => current && setThinking(false));
    return () => {
      current = false;
    };
  }, [computerToMove, fen, game.level]);

  const label = LEVELS[game.level].label;
  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        <div className={`chess-player${computerToMove ? " active" : ""}`}>
          <span className={`chess-dot xq ${computerSide}`} aria-hidden />
          <span className="chess-name">Computer</span>
          <span className="muted">{label}</span>
          <XqCaptured fen={fen} side={computerSide} />
        </div>
        <XiangqiBoard fen={fen} orientation={game.side} movable={!result && !computerToMove} lastMove={lastMove} onMove={(uci) => setGame((g) => ({ ...g, moves: [...g.moves, uci] }))} />
        <div className={`chess-player${!result && !computerToMove ? " active" : ""}`}>
          <span className={`chess-dot xq ${game.side}`} aria-hidden />
          <span className="chess-name">You</span>
          <XqCaptured fen={fen} side={game.side} />
        </div>
      </div>
      <div className="chess-side">
        <h2>
          vs Computer · {label} · you play {game.side === "w" ? "Red" : "Black"}
        </h2>
        {result ? (
          <p className="chess-result" role="status">
            {result.text}
          </p>
        ) : (
          <p className="muted" role="status">
            {engineError ?? (thinking ? "The computer is thinking…" : played.inCheck() ? "Check! Your move." : "Your move.")}
          </p>
        )}
        <XqMoveList moves={game.moves} />
        <p className="chess-actions">
          {!result && (
            <button type="button" onClick={() => setGame((g) => ({ ...g, resigned: true }))}>
              Resign
            </button>
          )}
          {result && game.moves.length > 0 && (
            <button type="button" className="primary" onClick={() => onReview(game.moves)}>
              Review game
            </button>
          )}
          <CopyPgnButton
            label="Copy game"
            pgn={() => {
              const computer = `Fairy-Stockfish (${label})`;
              return toRecord(game.moves, {
                event: "vs Computer",
                red: game.side === "w" ? "You" : computer,
                black: game.side === "b" ? "You" : computer,
                result: xqResult(result ? result.winner : undefined),
              });
            }}
          />
          <button
            type="button"
            onClick={() => {
              saveXqGame(null);
              onExit();
            }}
          >
            New game
          </button>
        </p>
      </div>
    </section>
  );
}
