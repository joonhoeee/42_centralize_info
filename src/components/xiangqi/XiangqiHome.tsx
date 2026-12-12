"use client";

import "@/components/chess/chess.css";
import "./xiangqi.css";
import { useEffect, useState } from "react";
import type { LobbyList } from "@/lib/chess/api";
import { GameHistory } from "@/components/chess/GameHistory";
import { KitProvider } from "@/components/chess/kit";
import { LiveGame } from "@/components/chess/LiveGame";
import { JoinByCode, Lobbies } from "@/components/chess/Lobbies";
import { newGameId } from "@/components/chess/ComputerGame";
import { LEVELS, type Level } from "@/lib/chess/levels";
import type { Side } from "@/lib/chess/settings";
import { parseRecord } from "@/lib/xiangqi/record";
import { Puzzles } from "@/components/chess/Puzzles";
import { XIANGQI_KIT, XIANGQI_PUZZLES } from "./kit";
import { XqLearn } from "./XqLearn";
import { XqTrain } from "./XqTrain";
import { XqPiece } from "./XiangqiBoard";
import { XqComputerGame, loadXqGame, type SavedXqGame } from "./XqComputerGame";
import { XqReview } from "./XqReview";

type Screen =
  | { kind: "home" }
  | { kind: "level" }
  | { kind: "side"; level: Level }
  | { kind: "computer"; game: SavedXqGame }
  | { kind: "players" }
  | { kind: "live"; id: string }
  | { kind: "paste"; text: string }
  | { kind: "history" }
  | { kind: "puzzles" }
  | { kind: "learn" }
  | { kind: "train" }
  | { kind: "review"; moves: string[]; red: string; black: string; orientation: Side; back: Screen };

const RELOADED = "xiangqi:reloaded";

/**
 * The engine needs this page cross-origin isolated, which only its own headers on a full page load give. Arriving
 * by an in-app link skips them, so reload once. Leaving the same way would keep the isolation and block other
 * pages' photos, so links out of here are full page loads too.
 */
function useIsolation() {
  useEffect(() => {
    try {
      if (window.crossOriginIsolated) sessionStorage.removeItem(RELOADED);
      else if (!sessionStorage.getItem(RELOADED)) {
        sessionStorage.setItem(RELOADED, "1");
        window.location.reload();
        return;
      }
    } catch {
      // storage blocked: no reload, and the computer says it can't start
    }
    const leave = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target || a.origin !== window.location.origin || a.pathname.startsWith("/xiangqi")) return;
      e.preventDefault();
      e.stopPropagation();
      window.location.assign(a.href);
    };
    document.addEventListener("click", leave, true);
    return () => document.removeEventListener("click", leave, true);
  }, []);
}

/** /xiangqi: Chinese chess, with the same shape as the chess page. */
export function XiangqiHome({ login }: { login: string }) {
  useIsolation();
  const [screen, setScreen] = useState<Screen>({ kind: "home" });

  useEffect(() => {
    let current = true;
    const saved = loadXqGame();
    if (saved) setScreen({ kind: "computer", game: saved });
    fetch("/api/xiangqi/lobbies", { cache: "no-store" })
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
    <KitProvider value={XIANGQI_KIT}>
      <main className="chess-page xq-page">
        {screen.kind === "home" && (
          <section className="chess-choice">
            <h1>Chinese Chess</h1>
            <p className="muted">Xiangqi (象棋): Red moves first. Win by checkmating the general — or by leaving the other side with no move at all.</p>
            <div className="chess-options chess-modes">
              <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "level" })}>
                <span className="chess-mode-art" aria-hidden="true">
                  <XqPiece type="k" color="b" />
                </span>
                <b>vs Computer</b>
                <span className="muted">Fairy-Stockfish, at the level you pick. Finished games go to your history.</span>
              </button>
              <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "players" })}>
                <span className="chess-mode-art" aria-hidden="true">
                  <XqPiece type="n" color="w" />
                  <XqPiece type="n" color="b" />
                </span>
                <b>vs Players</b>
                <span className="muted">Open a lobby or join one with a code, and play another 42KL student live.</span>
              </button>
              <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "paste", text: "" })}>
                <span className="chess-mode-art" aria-hidden="true">
                  <XqPiece type="c" color="w" />
                </span>
                <b>Review a game</b>
                <span className="muted">Paste a game in WXF or ICCS notation and see where it was won and lost.</span>
              </button>
            </div>
            <h2 className="chess-subhead">Get better</h2>
            <div className="chess-options chess-modes">
              <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "puzzles" })}>
                <span className="chess-mode-art" aria-hidden="true">
                  <XqPiece type="r" color="w" />
                  <span className="chess-mode-mark">?</span>
                </span>
                <b>Puzzles</b>
                <span className="muted">Find the winning move. Rated puzzles, mates in 1 to 3, and a three-minute sprint.</span>
              </button>
              <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "learn" })}>
                <span className="chess-mode-art" aria-hidden="true">
                  <XqPiece type="p" color="w" />
                </span>
                <b>Learn</b>
                <span className="muted">How the pieces move, the special rules, famous mates and opening ideas.</span>
              </button>
              <button type="button" className="chess-mode" onClick={() => setScreen({ kind: "train" })}>
                <span className="chess-mode-art" aria-hidden="true">
                  <XqPiece type="c" color="b" />
                  <XqPiece type="k" color="w" />
                </span>
                <b>Train</b>
                <span className="muted">Opening lines with the reason for every move, and endgames against the engine.</span>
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
                <span className="muted">{level === "hard" ? "Full-strength Fairy-Stockfish" : LEVELS[level].blurb}</span>
              </button>
            ))}
          </Choice>
        )}
        {screen.kind === "side" && (
          <Choice title="Which side do you want to play?" back={() => setScreen({ kind: "level" })}>
            {(["w", "b"] as Side[]).map((side) => (
              <button key={side} type="button" onClick={() => setScreen({ kind: "computer", game: { level: screen.level, side, moves: [], id: newGameId() } })}>
                {side === "w" ? "Red (you move first)" : "Black"}
              </button>
            ))}
          </Choice>
        )}
        {screen.kind === "computer" && (
          <XqComputerGame
            key={JSON.stringify(screen.game)}
            initial={screen.game}
            onExit={home}
            onReview={(moves) => {
              const computer = `Computer (${LEVELS[screen.game.level].label})`;
              const g = screen.game;
              setScreen({ kind: "review", moves, red: g.side === "w" ? "You" : computer, black: g.side === "b" ? "You" : computer, orientation: g.side, back: { kind: "computer", game: { ...g, moves } } });
            }}
          />
        )}
        {screen.kind === "players" && <Lobbies login={login} onGame={(id) => setScreen({ kind: "live", id })} onBack={home} />}
        {screen.kind === "live" && (
          <LiveGame
            id={screen.id}
            login={login}
            onExit={home}
            onReview={(moves, you) => setScreen({ kind: "review", moves, red: "Red", black: "Black", orientation: you, back: { kind: "live", id: screen.id } })}
          />
        )}
        {screen.kind === "puzzles" && <Puzzles kit={XIANGQI_PUZZLES} onBack={home} />}
        {screen.kind === "learn" && <XqLearn onBack={home} />}
        {screen.kind === "train" && <XqTrain onBack={home} />}
        {screen.kind === "history" && (
          <GameHistory onBack={home} onReview={(g) => setScreen({ kind: "review", moves: g.moves, red: g.white, black: g.black, orientation: g.you, back: { kind: "history" } })} />
        )}
        {screen.kind === "paste" && (
          <PasteGame
            initial={screen.text}
            onBack={home}
            onOpen={(text, g) => setScreen({ kind: "review", moves: g.moves, red: g.red, black: g.black, orientation: "w", back: { kind: "paste", text } })}
          />
        )}
        {screen.kind === "review" && (
          <XqReview key={screen.moves.join(" ")} moves={screen.moves} red={screen.red} black={screen.black} orientation={screen.orientation} onClose={() => setScreen(screen.back)} />
        )}
        <p className="muted chess-credit">
          Computer opponent: Fairy-Stockfish (GPL-3.0), source at{" "}
          <a href="https://github.com/fairy-stockfish/Fairy-Stockfish" target="_blank" rel="noopener noreferrer">
            github.com/fairy-stockfish/Fairy-Stockfish
          </a>{" "}
          and{" "}
          <a href="https://github.com/fairy-stockfish/fairy-stockfish.wasm" target="_blank" rel="noopener noreferrer">
            fairy-stockfish.wasm
          </a>
          .
        </p>
      </main>
    </KitProvider>
  );
}

/** /xiangqi/join/<code>, inside the Chinese chess kit. */
export function XqJoinByCode({ code, login }: { code: string; login: string }) {
  useIsolation();
  return (
    <KitProvider value={XIANGQI_KIT}>
      <JoinByCode code={code} login={login} />
    </KitProvider>
  );
}

function PasteGame({ initial, onBack, onOpen }: { initial: string; onBack(): void; onOpen(text: string, game: { moves: string[]; red: string; black: string }): void }) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="chess-choice">
      <h1>Review a game</h1>
      <form
        className="chess-paste"
        onSubmit={(e) => {
          e.preventDefault();
          const g = parseRecord(text);
          if (!g.ok) return setError(g.error);
          onOpen(text, g);
        }}
      >
        <label htmlFor="xq-game" className="muted">
          Paste one game. WXF (&ldquo;1. C2.5 H8+7&rdquo;), ICCS (&ldquo;h2-e2 h9-g7&rdquo;) and games copied from here all work.
        </label>
        <textarea
          id="xq-game"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          placeholder={'[Red "You"]\n[Black "A friend"]\n\n1. C2.5 H8+7 2. H2+3 R9.8 …'}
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
