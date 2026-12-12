// Fairy-Stockfish playing xiangqi, in the player's own browser. Browser only.
// The engine is vendored in public/fsf from the npm package fairy-stockfish-nnue.wasm 1.1.12 (GPL-3.0,
// github.com/fairy-stockfish/fairy-stockfish.wasm). It runs on threads, so the page must be cross-origin
// isolated: next.config sets the headers for /xiangqi and /fsf.
import { LEVELS, chooseMove, parseBestMove, parseCandidate, type Candidate, type Level } from "../chess/levels";
import { Game, moveUci } from "./rules";

export const FSF_BASE = "/fsf/";

type Fsf = { postMessage(cmd: string): void; addMessageListener(fn: (line: string) => void): void; terminate?(): void };
declare global {
  interface Window {
    Stockfish?: (opts?: object) => Promise<Fsf>;
  }
}

let loading: Promise<Fsf> | null = null;

/** Loads the engine once per page; later calls share it. */
function loadFsf(): Promise<Fsf> {
  if (loading) return loading;
  loading = (async () => {
    if (!window.crossOriginIsolated) throw new Error("not-isolated");
    if (!window.Stockfish) {
      await new Promise<void>((resolve, reject) => {
        const s = document.createElement("script");
        s.src = FSF_BASE + "stockfish.js";
        s.onload = () => resolve();
        s.onerror = () => reject(new Error("load"));
        document.head.appendChild(s);
      });
    }
    const sf = await window.Stockfish!({ locateFile: (f: string) => FSF_BASE + f });
    sf.postMessage("uci");
    sf.postMessage("setoption name UCI_Variant value xiangqi");
    return sf;
  })();
  loading.catch(() => (loading = null));
  return loading;
}

export type XqEngine = {
  /** The move the computer plays at `level`. */
  bestMove(fen: string, level: Level): Promise<string | null>;
  /** Full-strength look: best move, score and second-best score for the side to move. */
  evaluate(fen: string, depth?: number): Promise<{ best: string | null; score: number | null; second: number | null }>;
  quit(): void;
};

/** Whether this page can run the engine (it needs cross-origin isolation). */
export const engineSupported = () => typeof window !== "undefined" && window.crossOriginIsolated === true;

/** One question at a time, as with the chess engine. */
export function createXqEngine(): XqEngine {
  let listener: ((line: string) => void) | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let attached = false;
  let closed = false;

  const search = async (fen: string, multiPv: number, go: string) => {
    const sf = await loadFsf();
    if (!attached) {
      sf.addMessageListener((line) => listener?.(line));
      attached = true;
    }
    return new Promise<{ candidates: Candidate[]; best: string | null }>((resolve) => {
      const candidates = new Map<number, Candidate>();
      listener = (line) => {
        const c = parseCandidate(line);
        if (c) return void candidates.set(c.rank, c);
        if (!line.startsWith("bestmove")) return;
        listener = null;
        resolve({ candidates: [...candidates.values()], best: parseBestMove(line) });
      };
      sf.postMessage(`setoption name MultiPV value ${multiPv}`);
      sf.postMessage(`position fen ${fen}`);
      sf.postMessage(`go ${go}`);
    });
  };
  const enqueue = <T,>(job: () => Promise<T>): Promise<T> => {
    const answer = queue.then(() => {
      if (closed) throw new Error("closed");
      return job();
    });
    queue = answer.catch(() => null);
    return answer;
  };

  return {
    bestMove(fen, level) {
      const style = LEVELS[level];
      return enqueue(async () => {
        const { candidates, best } = await search(fen, style.multiPv, style.go);
        const legal = new Game(fen).legal().map(moveUci);
        return chooseMove(style, candidates, best, legal);
      });
    },
    evaluate(fen, depth = 12) {
      return enqueue(async () => {
        const { candidates, best } = await search(fen, 2, `depth ${depth}`);
        const top = candidates.find((c) => c.rank === 1);
        const next = candidates.find((c) => c.rank === 2);
        return { best: best ?? top?.move ?? null, score: top?.score ?? null, second: next?.score ?? null };
      });
    },
    quit() {
      // The engine is shared by the page; stop listening and drop anything queued.
      closed = true;
      listener = null;
    },
  };
}
