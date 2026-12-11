"use client";

import "./chess.css";
import { useEffect, useState } from "react";
import type { LobbyList } from "@/app/api/chess/lobbies/route";
import { LEVELS, type Level } from "@/lib/chess/levels";
import type { Side } from "@/lib/chess/settings";
import { pieceGlyph } from "./Board";
import { ComputerGame, loadComputerGame, type SavedComputerGame } from "./ComputerGame";
import { Lobbies } from "./Lobbies";
import { LiveGame } from "./LiveGame";

type Screen =
  | { kind: "home" }
  | { kind: "level" }
  | { kind: "side"; level: Level }
  | { kind: "computer"; game: SavedComputerGame }
  | { kind: "players" }
  | { kind: "live"; id: string };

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
              <span className="muted">Stockfish, at the level you pick. Your game is kept in this browser.</span>
            </button>
            <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "players" })}>
              <span className="chess-mode-art" aria-hidden="true">
                <span className="piece w">{pieceGlyph("n")}</span>
                <span className="piece b">{pieceGlyph("n")}</span>
              </span>
              <b>vs Players</b>
              <span className="muted">Open a lobby or join one with a code, and play another 42KL student live.</span>
            </button>
          </div>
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
            <button key={side} type="button" onClick={() => setScreen({ kind: "computer", game: { level: screen.level, side, moves: [] } })}>
              {side === "w" ? "White (you move first)" : "Black"}
            </button>
          ))}
        </Choice>
      )}
      {screen.kind === "computer" && <ComputerGame key={JSON.stringify(screen.game)} initial={screen.game} onExit={home} />}
      {screen.kind === "players" && <Lobbies login={login} onGame={(id) => setScreen({ kind: "live", id })} onBack={home} />}
      {screen.kind === "live" && <LiveGame id={screen.id} login={login} onExit={home} />}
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
