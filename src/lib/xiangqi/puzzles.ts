// Chinese chess puzzles: generated with Fairy-Stockfish by scripts/build-xq-puzzles.mjs (there is no open xiangqi
// puzzle database). Same shape and conventions as the chess ones: `fen` is the position before the opponent's
// move, `moves[0]` is that move, and the solver plays moves[1], moves[3], …
import type { MoveCheck, Puzzle } from "../chess/puzzles";
import type { Side } from "../chess/settings";
import { Game } from "./rules";

export const loadXqPuzzles = (): Promise<Puzzle[]> => import("./data/puzzles.json").then((m) => m.default as Puzzle[]);

export const XQ_PUZZLE_THEMES: { id: string; label: string }[] = [
  { id: "mateIn1", label: "Mate in 1" },
  { id: "mateIn2", label: "Mate in 2" },
  { id: "mateIn3", label: "Mate in 3" },
  { id: "material", label: "Win material" },
  { id: "opening", label: "Opening" },
  { id: "middlegame", label: "Middlegame" },
  { id: "endgame", label: "Endgame" },
];

export const xqSolverSide = (p: Puzzle): Side => (p.fen.split(" ")[1] === "w" ? "b" : "w");

export const xqPuzzleFen = (p: Puzzle, ply: number) => new Game(p.fen, p.moves.slice(0, ply)).fen();

/** As for chess: the next solution move, or any move that wins on the spot (checkmate, or no moves left). */
export function xqCheckMove(p: Puzzle, ply: number, uci: string): MoveCheck {
  if (uci === p.moves[ply]) return ply + 1 >= p.moves.length ? "solved" : "correct";
  const game = new Game(p.fen, p.moves.slice(0, ply));
  const mover = game.turn;
  try {
    game.play(uci);
  } catch {
    return "wrong";
  }
  return game.end()?.winner === mover ? "solved" : "wrong";
}
