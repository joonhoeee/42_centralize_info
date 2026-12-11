"use client";

import { useEffect, useRef, useState } from "react";
import { createEngine, type Engine } from "@/lib/chess/engine";
import { LEVELS, isLevel, type Level } from "@/lib/chess/levels";
import type { Side } from "@/lib/chess/settings";
import { toPgn, pgnResult } from "@/lib/chess/pgn";
import { Board, Captured, CopyPgnButton, MoveList, positionAfter } from "./Board";
import { GameReview } from "./GameReview";

const SAVE_KEY = "chess:computer";
/**
 * `id` names the game in the history (games saved before the history existed get one when loaded); `recorded` is
 * set once the server has kept the finished game, so it is sent only once.
 */
export type SavedComputerGame = { level: Level; side: Side; moves: string[]; resigned?: boolean; id?: string; recorded?: boolean };

/** A fresh id for a game, for the history. */
export const newGameId = () => crypto.randomUUID();

/** The game against the computer kept in this browser, so a refresh picks it up again. Null when there is none. */
export function loadComputerGame(): SavedComputerGame | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
    if (!raw || !isLevel(raw.level) || (raw.side !== "w" && raw.side !== "b") || !Array.isArray(raw.moves)) return null;
    positionAfter(raw.moves); // throws on a damaged list
    return raw as SavedComputerGame;
  } catch {
    return null;
  }
}
function saveComputerGame(g: SavedComputerGame | null) {
  try {
    if (g) localStorage.setItem(SAVE_KEY, JSON.stringify(g));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    // private window or storage blocked: the game simply is not kept
  }
}

function resultText(g: SavedComputerGame, chess: ReturnType<typeof positionAfter>["chess"]): string | null {
  if (g.resigned) return "You resigned. The computer wins.";
  if (chess.isCheckmate()) return chess.turn() === g.side ? "Checkmate. The computer wins." : "Checkmate. You win!";
  if (chess.isStalemate()) return "Stalemate. It's a draw.";
  if (chess.isInsufficientMaterial()) return "Neither side can checkmate. It's a draw.";
  if (chess.isThreefoldRepetition()) return "The same position came up three times. It's a draw.";
  if (chess.isDrawByFiftyMoves()) return "Fifty moves without a capture or pawn move. It's a draw.";
  return null;
}

/** Who won: a side, null for a draw, undefined while the game goes on. */
function winnerOf(g: SavedComputerGame, chess: ReturnType<typeof positionAfter>["chess"]): Side | null | undefined {
  if (g.resigned) return g.side === "w" ? "b" : "w";
  if (chess.isCheckmate()) return chess.turn() === "w" ? "b" : "w";
  return chess.isGameOver() ? null : undefined;
}

/** A game against Stockfish, run in this browser. No clock, not rated, never sent to the server. */
export function ComputerGame({ initial, onExit }: { initial: SavedComputerGame; onExit(): void }) {
  const [game, setGame] = useState<SavedComputerGame>(() => ({ ...initial, id: initial.id ?? newGameId() }));
  const [thinking, setThinking] = useState(false);
  const [engineError, setEngineError] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const engine = useRef<Engine | null>(null);
  const { fen, lastMove, chess } = positionAfter(game.moves);
  const result = resultText(game, chess);
  const computerToMove = !result && chess.turn() !== game.side;
  const computerSide: Side = game.side === "w" ? "b" : "w";

  useEffect(() => {
    try {
      engine.current = createEngine();
    } catch {
      setEngineError(true);
    }
    return () => engine.current?.quit();
  }, []);

  useEffect(() => saveComputerGame(game), [game]);

  // A finished game goes to the history once. If sending fails it is tried again the next time the page opens it.
  const finished = Boolean(result) && game.moves.length > 0 && !game.recorded;
  useEffect(() => {
    if (!finished) return;
    let current = true;
    fetch("/api/chess/history", {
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
    // The weaker levels answer almost instantly; a short pause reads as the computer thinking.
    const pause = new Promise((r) => setTimeout(r, 500));
    Promise.all([engine.current.bestMove(fen, game.level), pause])
      .then(([uci]) => {
        if (!current) return;
        if (!uci) return setEngineError(true);
        setGame((g) => ({ ...g, moves: [...g.moves, uci] }));
      })
      .catch(() => current && setEngineError(true))
      .finally(() => current && setThinking(false));
    return () => {
      current = false;
    };
  }, [computerToMove, fen, game.level]);

  const newGame = () => {
    saveComputerGame(null);
    onExit();
  };

  if (reviewing && result) {
    const computer = `Computer (${LEVELS[game.level].label})`;
    return (
      <GameReview
        moves={game.moves}
        white={game.side === "w" ? "You" : computer}
        black={game.side === "b" ? "You" : computer}
        orientation={game.side}
        onClose={() => setReviewing(false)}
      />
    );
  }

  return (
    <section className="card chess-game">
      <div className="chess-board-col">
        <div className={`chess-player${computerToMove ? " active" : ""}`}>
          <span className={`chess-dot ${computerSide}`} aria-hidden />
          <span className="chess-name">Computer</span>
          <span className="muted">{LEVELS[game.level].label}</span>
          <Captured fen={fen} side={computerSide} />
        </div>
        <Board fen={fen} orientation={game.side} movable={!result && !computerToMove} lastMove={lastMove} onMove={(uci) => setGame((g) => ({ ...g, moves: [...g.moves, uci] }))} />
        <div className={`chess-player${!result && !computerToMove ? " active" : ""}`}>
          <span className={`chess-dot ${game.side}`} aria-hidden />
          <span className="chess-name">You</span>
          <Captured fen={fen} side={game.side} />
        </div>
      </div>
      <div className="chess-side">
        <h2>
          vs Computer · {LEVELS[game.level].label} · you play {game.side === "w" ? "White" : "Black"}
        </h2>
        {result ? (
          <p className="chess-result" role="status">
            {result}
          </p>
        ) : (
          <p className="muted" role="status">
            {engineError ? "The computer couldn't start. Try reloading the page." : thinking ? "The computer is thinking…" : chess.inCheck() ? "Check! Your move." : "Your move."}
          </p>
        )}
        <MoveList moves={game.moves} />
        <p className="chess-actions">
          {!result && (
            <button type="button" onClick={() => setGame((g) => ({ ...g, resigned: true }))}>
              Resign
            </button>
          )}
          {result && game.moves.length > 0 && (
            <button type="button" className="primary" onClick={() => setReviewing(true)}>
              Review game
            </button>
          )}
          <CopyPgnButton
            pgn={() => {
              const computer = `Stockfish (${LEVELS[game.level].label})`;
              return toPgn(game.moves, {
                event: "vs Computer",
                white: game.side === "w" ? "You" : computer,
                black: game.side === "b" ? "You" : computer,
                result: pgnResult(winnerOf(game, chess)),
              });
            }}
          />
          <button type="button" onClick={newGame}>
            New game
          </button>
        </p>
      </div>
    </section>
  );
}
