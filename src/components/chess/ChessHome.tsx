"use client";

import "./chess.css";
import { useEffect, useState } from "react";
import type { LobbyList } from "@/app/api/chess/lobbies/route";
import { LEVELS, type Level } from "@/lib/chess/levels";
import { parsePgn } from "@/lib/chess/pgn";
import type { Side } from "@/lib/chess/settings";
import { pieceGlyph } from "./Board";
import { ComputerGame, loadComputerGame, newGameId, type SavedComputerGame } from "./ComputerGame";
import { GameHistory } from "./GameHistory";
import { Learn } from "./Learn";
import { Puzzles } from "./Puzzles";
import { Train } from "./Train";
import { GameReview, GradeIcon } from "./GameReview";
import { Lobbies } from "./Lobbies";
import { LiveGame } from "./LiveGame";

type Screen =
  | { kind: "home" }
  | { kind: "level" }
  | { kind: "side"; level: Level }
  | { kind: "computer"; game: SavedComputerGame }
  | { kind: "players" }
  | { kind: "live"; id: string }
  | { kind: "paste"; text: string }
  | { kind: "history" }
  | { kind: "puzzles" }
  | { kind: "learn" }
  | { kind: "train" }
  /** A review, and the screen "Back" returns to. */
  | { kind: "review"; moves: string[]; white: string; black: string; orientation: Side; back: Screen };

/**
 * The chess page: first a choice between the computer and other players. If you have a live game or lobby
 * open, you go straight back to it; otherwise a game against the computer kept in this browser is resumed.
 */
export function ChessHome({ login }: { login: string }) {
  const [screen, setScreen] = useState<Screen>({ kind: "home" });

  useEffect(() => {
    let current = true;
    const saved = loadComputerGame();
    if (saved) setScreen({ kind: "computer", game: saved });
    fetch("/api/chess/lobbies", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<LobbyList>) : null))
      .then((list) => {
        if (!current || !list?.mine) return;
        setScreen(list.mine.status === "playing" ? { kind: "live", id: list.mine.id } : { kind: "players" });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  const home = () => setScreen({ kind: "home" });

  return (
    <main className="chess-page">
      {screen.kind === "home" && (
        <section className="chess-choice">
          <h1>Chess</h1>
          <div className="chess-options chess-modes">
            <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "level" })}>
              <span className="chess-mode-art" aria-hidden="true">
                <span className="piece b">{pieceGlyph("k")}</span>
              </span>
              <b>vs Computer</b>
              <span className="muted">Stockfish, at the level you pick. Finished games go to your history.</span>
            </button>
            <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "players" })}>
              <span className="chess-mode-art" aria-hidden="true">
                <span className="piece w">{pieceGlyph("n")}</span>
                <span className="piece b">{pieceGlyph("n")}</span>
              </span>
              <b>vs Players</b>
              <span className="muted">Open a lobby or join one with a code, and play another 42KL student live.</span>
            </button>
            <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "paste", text: "" })}>
              <span className="chess-mode-art chess-review" aria-hidden="true">
                <span className="piece w">{pieceGlyph("b")}</span>
                <GradeIcon grade="brilliant" title={false} />
              </span>
              <b>Review a game</b>
              <span className="muted">Paste a game in PGN from anywhere and see where it was won and lost.</span>
            </button>
          </div>
          <h2 className="chess-subhead">Get better</h2>
          <div className="chess-options chess-modes">
            <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "puzzles" })}>
              <span className="chess-mode-art" aria-hidden="true">
                <span className="piece w">{pieceGlyph("q")}</span>
                <span className="chess-mode-mark">?</span>
              </span>
              <b>Puzzles</b>
              <span className="muted">Find the winning move. Rated puzzles, themes to practise, and a three-minute sprint.</span>
            </button>
            <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "learn" })}>
              <span className="chess-mode-art" aria-hidden="true">
                <span className="piece w">{pieceGlyph("p")}</span>
              </span>
              <b>Learn</b>
              <span className="muted">Short lessons from how the pieces move to forks, pins and opening ideas.</span>
            </button>
            <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "train" })}>
              <span className="chess-mode-art" aria-hidden="true">
                <span className="piece b">{pieceGlyph("r")}</span>
                <span className="piece w">{pieceGlyph("k")}</span>
              </span>
              <b>Train</b>
              <span className="muted">Endgames against Stockfish, opening lines from memory, and a coordinates drill.</span>
            </button>
          </div>
          <button type="button" className="chess-history-link" onClick={() => setScreen({ kind: "history" })}>
            Your game history ›
          </button>
        </section>
      )}
      {screen.kind === "level" && (
        <Choice title="How hard should the computer play?" back={home}>
          {(Object.keys(LEVELS) as Level[]).map((level) => (
            <button key={level} type="button" className="chess-level" onClick={() => setScreen({ kind: "side", level })}>
              <b>{LEVELS[level].label}</b>
              <span className="muted">{LEVELS[level].blurb}</span>
            </button>
          ))}
        </Choice>
      )}
      {screen.kind === "side" && (
        <Choice title="Which side do you want to play?" back={() => setScreen({ kind: "level" })}>
          {(["w", "b"] as Side[]).map((side) => (
            <button key={side} type="button" onClick={() => setScreen({ kind: "computer", game: { level: screen.level, side, moves: [], id: newGameId() } })}>
              {side === "w" ? "White (you move first)" : "Black"}
            </button>
          ))}
        </Choice>
      )}
      {screen.kind === "computer" && <ComputerGame key={JSON.stringify(screen.game)} initial={screen.game} onExit={home} />}
      {screen.kind === "players" && <Lobbies login={login} onGame={(id) => setScreen({ kind: "live", id })} onBack={home} />}
      {screen.kind === "live" && <LiveGame id={screen.id} login={login} onExit={home} />}
      {screen.kind === "puzzles" && <Puzzles onBack={home} />}
      {screen.kind === "learn" && <Learn onBack={home} />}
      {screen.kind === "train" && <Train onBack={home} />}
      {screen.kind === "history" && (
        <GameHistory
          onBack={home}
          onReview={(g) => setScreen({ kind: "review", moves: g.moves, white: g.white, black: g.black, orientation: g.you, back: { kind: "history" } })}
        />
      )}
      {screen.kind === "paste" && (
        <PasteGame
          initial={screen.text}
          onBack={home}
          onReview={(text, game) =>
            setScreen({ kind: "review", moves: game.moves, white: game.white, black: game.black, orientation: "w", back: { kind: "paste", text } })
          }
        />
      )}
      {screen.kind === "review" && (
        <GameReview moves={screen.moves} white={screen.white} black={screen.black} orientation={screen.orientation} onClose={() => setScreen(screen.back)} />
      )}
      <p className="muted chess-credit">
        Computer opponent: Stockfish (GPL-3.0), source at{" "}
        <a href="https://github.com/official-stockfish/Stockfish" target="_blank" rel="noopener noreferrer">
          github.com/official-stockfish/Stockfish
        </a>
        .
      </p>
    </main>
  );
}

/** A box to paste a PGN into; it is checked before the review opens. */
function PasteGame({ initial, onBack, onReview }: { initial: string; onBack(): void; onReview(text: string, game: { moves: string[]; white: string; black: string }): void }) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const game = parsePgn(text);
    if (!game.ok) return setError(game.error);
    onReview(text, game);
  };
  return (
    <section className="chess-choice">
      <h1>Review a game</h1>
      <form className="chess-paste" onSubmit={submit}>
        <label htmlFor="chess-pgn" className="muted">
          Paste one game in PGN, from here or any chess site. Headers are optional: &ldquo;1. e4 e5 2. Nf3&rdquo; works too.
        </label>
        <textarea
          id="chess-pgn"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          placeholder={'[White "You"]\n[Black "A friend"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 …'}
          spellCheck={false}
          autoFocus
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p className="chess-actions">
          <button type="submit" className="primary">
            Review
          </button>
          <button type="button" className="link" onClick={onBack}>
            ‹ Back
          </button>
        </p>
      </form>
    </section>
  );
}

function Choice({ title, back, children }: { title: string; back(): void; children: React.ReactNode }) {
  return (
    <section className="chess-choice">
      <h1>{title}</h1>
      <div className="chess-options">{children}</div>
      <button type="button" className="link" onClick={back}>
        ‹ Back
      </button>
    </section>
  );
}
