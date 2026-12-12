// Fairy-Stockfish playing xiangqi, in the player's own browser. Browser only.
// The engine is vendored in public/fsf from the npm package fairy-stockfish-nnue.wasm 1.1.12 (GPL-3.0,
// github.com/fairy-stockfish/fairy-stockfish.wasm). It runs on threads, so the page must be cross-origin
// isolated: next.config sets the headers for /xiangqi and /fsf.
import { LEVELS, chooseMove, parseBestMove, parseCandidate, type Candidate, type Level } from "../chess/levels";
import { Game, moveUci } from "./rules";

export const FSF_BASE = "/fsf/";
/** Depth for grading each position of a reviewed game, and for the live lines. */
export const XQ_REVIEW_DEPTH = 12;
/** …but no longer than this per position, so a long game is graded in a couple of minutes. */
export const XQ_REVIEW_MS = 700;
export const XQ_LIVE_DEPTH = 18;
export const XQ_LIVE_LINES = 3;

type Fsf = { postMessage(cmd: string): void; addMessageListener(fn: (line: string) => void): void };
declare global {
  interface Window {
    Stockfish?: (opts?: object) => Promise<Fsf>;
  }
}

/**
 * One engine per job ("play", "review", "live"), each loaded once per page and kept: the build can't be shut
 * down, so a later review reuses the same instance. Each has one listener at a time, set with `listen`.
 */
type Instance = { sf: Fsf; listen(fn: ((line: string) => void) | null): void };
const instances = new Map<string, Promise<Instance>>();

async function loadScript() {
  if (window.Stockfish) return;
  await new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = FSF_BASE + "stockfish.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("load"));
    document.head.appendChild(s);
  });
}

function instance(key: string): Promise<Instance> {
  const known = instances.get(key);
  if (known) return known;
  const made = (async () => {
    if (!window.crossOriginIsolated) throw new Error("not-isolated");
    await loadScript();
    const sf = await window.Stockfish!({ locateFile: (f: string) => FSF_BASE + f });
    let listener: ((line: string) => void) | null = null;
    sf.addMessageListener((line) => listener?.(line));
    sf.postMessage("uci");
    sf.postMessage("setoption name UCI_Variant value xiangqi");
    return { sf, listen: (fn: ((line: string) => void) | null) => void (listener = fn) };
  })();
  made.catch(() => instances.delete(key));
  instances.set(key, made);
  return made;
}

/** Stops whatever the instance was doing and waits until it has (its leftover output is dropped). */
function settle(inst: Instance): Promise<void> {
  return new Promise((resolve) => {
    inst.listen((line) => {
      if (line.trim() === "readyok") resolve();
    });
    inst.sf.postMessage("stop");
    inst.sf.postMessage("isready");
  });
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

/** One question at a time, as with the chess engine. `key` picks the engine instance. */
export function createXqEngine(key = "play"): XqEngine {
  let queue: Promise<unknown> = Promise.resolve();
  let closed = false;

  const search = async (fen: string, multiPv: number, go: string) => {
    const inst = await instance(key);
    await settle(inst);
    if (closed) throw new Error("closed");
    return new Promise<{ candidates: Candidate[]; best: string | null }>((resolve) => {
      const candidates = new Map<number, Candidate>();
      inst.listen((line) => {
        if (/ (upper|lower)bound /.test(line)) return;
        const c = parseCandidate(line);
        if (c) return void candidates.set(c.rank, c);
        if (!line.startsWith("bestmove")) return;
        inst.listen(null);
        resolve({ candidates: [...candidates.values()], best: parseBestMove(line) });
      });
      inst.sf.postMessage(`setoption name MultiPV value ${multiPv}`);
      inst.sf.postMessage(`position fen ${fen}`);
      inst.sf.postMessage(`go ${go}`);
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
    evaluate(fen, depth = XQ_REVIEW_DEPTH) {
      return enqueue(async () => {
        const { candidates, best } = await search(fen, 2, `depth ${depth} movetime ${XQ_REVIEW_MS}`);
        const top = candidates.find((c) => c.rank === 1);
        const next = candidates.find((c) => c.rank === 2);
        return { best: best ?? top?.move ?? null, score: top?.score ?? null, second: next?.score ?? null };
      });
    },
    quit() {
      closed = true;
      void instances.get(key)?.then((inst) => {
        inst.listen(null);
        inst.sf.postMessage("stop");
      });
    },
  };
}

export type XqLines = Candidate[];
export type XqAnalyser = { analyse(fen: string, onLines: (lines: XqLines) => void): void; stop(): void; quit(): void };

/** The engine's best few lines for one position at a time, streaming as it searches deeper; a new position restarts it. */
export function createXqAnalyser(): XqAnalyser {
  let job = 0;
  let closed = false;
  const run = async (fen: string | null, onLines?: (lines: XqLines) => void) => {
    const mine = ++job;
    const inst = await instance("live");
    await settle(inst);
    if (mine !== job || closed || !fen || !onLines) return;
    const lines = new Map<number, Candidate>();
    inst.listen((line) => {
      if (mine !== job || / (upper|lower)bound /.test(line)) return;
      const c = parseCandidate(line);
      if (!c) return;
      lines.set(c.rank, c);
      onLines([...lines.values()].sort((a, b) => a.rank - b.rank));
    });
    inst.sf.postMessage(`setoption name MultiPV value ${XQ_LIVE_LINES}`);
    inst.sf.postMessage(`position fen ${fen}`);
    inst.sf.postMessage(`go depth ${XQ_LIVE_DEPTH}`);
  };
  return {
    analyse(fen, onLines) {
      if (!closed) run(fen, onLines).catch(() => {});
    },
    stop() {
      run(null).catch(() => {});
    },
    quit() {
      closed = true;
      run(null).catch(() => {});
    },
  };
}
