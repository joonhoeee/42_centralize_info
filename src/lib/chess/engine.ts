// Stockfish in a Web Worker, in the player's own browser. Browser only: nothing here runs on the server.
import { Chess } from "chess.js";
import { LEVELS, chooseMove, parseBestMove, parseCandidate, type Candidate, type Level } from "./levels";

export const ENGINE_URL = "/stockfish/stockfish-19-lite-single.js";

export type Engine = { bestMove(fen: string, level: Level): Promise<string | null>; quit(): void };

const legalMoves = (fen: string) => new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ""));

/** Starts the engine. One question at a time: a new `bestMove` waits for the one before it. */
export function createEngine(workerUrl = ENGINE_URL): Engine {
  const worker = new Worker(workerUrl);
  let listener: ((line: string) => void) | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  worker.onmessage = (e: MessageEvent) => listener?.(String(e.data));
  worker.postMessage("uci");

  const ask = (fen: string, level: Level) =>
    new Promise<string | null>((resolve) => {
      const style = LEVELS[level];
      // Deeper lines overwrite shallower ones for the same rank, so this ends with the final search's moves.
      const candidates = new Map<number, Candidate>();
      listener = (line) => {
        const c = parseCandidate(line);
        if (c) return void candidates.set(c.rank, c);
        if (!line.startsWith("bestmove")) return;
        listener = null;
        resolve(chooseMove(style, [...candidates.values()], parseBestMove(line), legalMoves(fen)));
      };
      worker.postMessage("setoption name Skill Level value 20");
      worker.postMessage(`setoption name MultiPV value ${style.multiPv}`);
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go ${style.go}`);
    });

  return {
    bestMove(fen, level) {
      const answer = queue.then(() => ask(fen, level));
      queue = answer.catch(() => null);
      return answer;
    },
    quit() {
      listener = null;
      worker.terminate();
    },
  };
}
