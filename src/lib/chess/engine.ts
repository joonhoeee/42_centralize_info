// Stockfish in a Web Worker, in the player's own browser. Browser only: nothing here runs on the server.
import { Chess } from "chess.js";
import { LEVELS, chooseMove, parseBestMove, parseCandidate, type Candidate, type Level } from "./levels";

export const ENGINE_URL = "/stockfish/stockfish-19-lite-single.js";

/** How deep the post-game review looks at each position. */
export const REVIEW_DEPTH = 12;

export type Engine = {
  /** The move the computer plays at `level`. */
  bestMove(fen: string, level: Level): Promise<string | null>;
  /** Full-strength look at a position: its best move, its score and the second-best move's score, for the side to move. */
  evaluate(fen: string, depth?: number): Promise<{ best: string | null; score: number | null; second: number | null }>;
  quit(): void;
};

const legalMoves = (fen: string) => new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ""));

/** Starts the engine. One question at a time: a new one waits for the one before it. */
export function createEngine(workerUrl = ENGINE_URL): Engine {
  const worker = new Worker(workerUrl);
  let listener: ((line: string) => void) | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  worker.onmessage = (e: MessageEvent) => listener?.(String(e.data));
  worker.postMessage("uci");

  /** One search: the engine's top moves (deeper lines replace shallower ones) and its own answer. */
  const search = (fen: string, multiPv: number, go: string) =>
    new Promise<{ candidates: Candidate[]; best: string | null }>((resolve) => {
      const candidates = new Map<number, Candidate>();
      listener = (line) => {
        const c = parseCandidate(line);
        if (c) return void candidates.set(c.rank, c);
        if (!line.startsWith("bestmove")) return;
        listener = null;
        resolve({ candidates: [...candidates.values()], best: parseBestMove(line) });
      };
      worker.postMessage("setoption name Skill Level value 20");
      worker.postMessage(`setoption name MultiPV value ${multiPv}`);
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go ${go}`);
    });

  const enqueue = <T,>(job: () => Promise<T>): Promise<T> => {
    const answer = queue.then(job);
    queue = answer.catch(() => null);
    return answer;
  };

  return {
    bestMove(fen, level) {
      const style = LEVELS[level];
      return enqueue(async () => {
        const { candidates, best } = await search(fen, style.multiPv, style.go);
        return chooseMove(style, candidates, best, legalMoves(fen));
      });
    },
    evaluate(fen, depth = REVIEW_DEPTH) {
      return enqueue(async () => {
        // Two lines, so the review can tell when the best move was the only good one.
        const { candidates, best } = await search(fen, 2, `depth ${depth}`);
        const top = candidates.find((c) => c.rank === 1);
        const next = candidates.find((c) => c.rank === 2);
        return { best: best ?? top?.move ?? null, score: top?.score ?? null, second: next?.score ?? null };
      });
    },
    quit() {
      listener = null;
      worker.terminate();
    },
  };
}

/** How deep, and how many lines, the review's live analysis of the shown position goes. */
export const LIVE_DEPTH = 18;
export const LIVE_LINES = 3;

/** The engine's top lines for one position, best first; scores are for the side to move. */
export type Lines = Candidate[];

export type Analyser = {
  /** Looks at `fen`, calling `onLines` as each deeper answer arrives. A new call replaces the one before. */
  analyse(fen: string, onLines: (lines: Lines) => void): void;
  stop(): void;
  quit(): void;
};

/**
 * A second engine for the review's "analysis board": it follows whatever position is shown, stopping the old
 * search as soon as the position changes, and reports its lines as they deepen.
 */
export function createAnalyser(workerUrl = ENGINE_URL): Analyser {
  const worker = new Worker(workerUrl);
  let searching = false;
  let next: { fen: string; onLines: (lines: Lines) => void } | null = null;
  let active: { onLines: (lines: Lines) => void; lines: Map<number, Candidate> } | null = null;

  const start = () => {
    if (!next) return;
    const job = next;
    next = null;
    active = { onLines: job.onLines, lines: new Map() };
    searching = true;
    worker.postMessage("setoption name Skill Level value 20");
    worker.postMessage(`setoption name MultiPV value ${LIVE_LINES}`);
    worker.postMessage(`position fen ${job.fen}`);
    worker.postMessage(`go depth ${LIVE_DEPTH}`);
  };
  const halt = () => {
    active = null;
    if (searching) worker.postMessage("stop");
  };

  worker.onmessage = (e: MessageEvent) => {
    const line = String(e.data);
    if (line.startsWith("bestmove")) {
      searching = false;
      active = null;
      return start();
    }
    // Bound lines are a search still settling; wait for the exact score.
    if (!active || / (upper|lower)bound /.test(line)) return;
    const c = parseCandidate(line);
    if (!c) return;
    active.lines.set(c.rank, c);
    active.onLines([...active.lines.values()].sort((a, b) => a.rank - b.rank));
  };
  worker.postMessage("uci");

  return {
    analyse(fen, onLines) {
      next = { fen, onLines };
      if (searching) halt();
      else start();
    },
    stop() {
      next = null;
      halt();
    },
    quit() {
      next = null;
      active = null;
      worker.terminate();
    },
  };
}
