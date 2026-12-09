// Stockfish in a Web Worker, in the player's own browser. Browser only: nothing here runs on the server.
import { LEVELS, parseBestMove, type Level } from "./levels";

export const ENGINE_URL = "/stockfish/stockfish-19-lite-single.js";

export type Engine = { bestMove(fen: string, level: Level): Promise<string | null>; quit(): void };

/** Starts the engine. One question at a time: a new `bestMove` waits for the one before it. */
export function createEngine(workerUrl = ENGINE_URL): Engine {
  const worker = new Worker(workerUrl);
  let listener: ((line: string) => void) | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  worker.onmessage = (e: MessageEvent) => listener?.(String(e.data));
  worker.postMessage("uci");

  const ask = (fen: string, level: Level) =>
    new Promise<string | null>((resolve) => {
      const { skill, movetimeMs } = LEVELS[level];
      listener = (line) => {
        if (!line.startsWith("bestmove")) return;
        listener = null;
        resolve(parseBestMove(line));
      };
      worker.postMessage(`setoption name Skill Level value ${skill}`);
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go movetime ${movetimeMs}`);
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
