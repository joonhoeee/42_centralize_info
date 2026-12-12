// Chess puzzles: picking one at the right level, checking the solver's moves, and the puzzle rating.
// Puzzles follow the Lichess convention: `fen` is the position before the opponent's move, `moves[0]` is that move,
// and the solver plays moves[1], moves[3], … with the opponent's replies in between.
import { Chess } from "chess.js";
import { kFactor } from "./rating";
import type { Side } from "./settings";

export type Puzzle = { id: string; fen: string; moves: string[]; rating: number; themes: string[] };

/** The puzzle set, loaded on demand (a separate chunk in the browser). */
export const loadPuzzles = (): Promise<Puzzle[]> => import("./data/puzzles.json").then((m) => m.default as Puzzle[]);

export const PUZZLE_START_RATING = 1000;
/** Ids remembered per player so puzzles don't repeat soon. */
export const SEEN_KEPT = 600;

/** Themes offered for practice, with how they are shown. */
export const PUZZLE_THEMES: { id: string; label: string }[] = [
  { id: "mateIn1", label: "Mate in 1" },
  { id: "mateIn2", label: "Mate in 2" },
  { id: "mateIn3", label: "Mate in 3" },
  { id: "fork", label: "Fork" },
  { id: "pin", label: "Pin" },
  { id: "skewer", label: "Skewer" },
  { id: "discoveredAttack", label: "Discovered attack" },
  { id: "hangingPiece", label: "Hanging piece" },
  { id: "sacrifice", label: "Sacrifice" },
  { id: "deflection", label: "Deflection" },
  { id: "backRankMate", label: "Back-rank mate" },
  { id: "promotion", label: "Promotion" },
  { id: "defensiveMove", label: "Defensive move" },
  { id: "opening", label: "Opening" },
  { id: "endgame", label: "Endgame" },
  { id: "rookEndgame", label: "Rook endgame" },
  { id: "pawnEndgame", label: "Pawn endgame" },
];

const play = (chess: Chess, uci: string) => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** The side the solver plays: the one not making the first (setup) move. */
export function solverSide(p: Puzzle): Side {
  return p.fen.split(" ")[1] === "w" ? "b" : "w";
}

/** The position after the first `ply` moves of the puzzle (1 = the setup move made, the solver to play). */
export function puzzleFen(p: Puzzle, ply: number): string {
  const chess = new Chess(p.fen);
  for (const m of p.moves.slice(0, ply)) play(chess, m);
  return chess.fen();
}

export type MoveCheck = "correct" | "solved" | "wrong";

/**
 * The solver's move at `ply` (an odd index into `moves`): "correct" when it is the next solution move and more
 * follow, "solved" when it finishes the puzzle (including any other move that checkmates), else "wrong".
 */
export function checkMove(p: Puzzle, ply: number, uci: string): MoveCheck {
  if (uci === p.moves[ply]) return ply + 1 >= p.moves.length ? "solved" : "correct";
  const chess = new Chess(puzzleFen(p, ply));
  try {
    play(chess, uci);
  } catch {
    return "wrong";
  }
  return chess.isCheckmate() ? "solved" : "wrong";
}

/**
 * A puzzle near `rating` that hasn't been seen, optionally of one theme. The window widens until something fits;
 * if everything has been seen, seen puzzles come back.
 */
export function pickPuzzle(puzzles: Puzzle[], rating: number, seen: Set<string>, rand: () => number = Math.random, theme?: string): Puzzle | null {
  const pool = theme ? puzzles.filter((p) => p.themes.includes(theme)) : puzzles;
  if (!pool.length) return null;
  for (const window of [100, 200, 350, 600, 1000, 3000]) {
    const near = pool.filter((p) => Math.abs(p.rating - rating) <= window && !seen.has(p.id));
    if (near.length) return near[Math.floor(rand() * near.length)];
  }
  return pool[Math.floor(rand() * pool.length)];
}

/** How much the player's puzzle rating moves for one puzzle. */
export function puzzleRatingChange(player: { rating: number; attempts: number }, puzzleRating: number, solved: boolean): number {
  const expected = 1 / (1 + 10 ** ((puzzleRating - player.rating) / 400));
  return Math.round(kFactor(player.attempts) * ((solved ? 1 : 0) - expected));
}

/** The puzzles for a sprint: easy to start, each a little harder. */
export function sprintRating(solvedSoFar: number): number {
  return 500 + solvedSoFar * 60;
}

export type PuzzlePlayer = { login: string; rating: number; attempts: number; solved: number; bestSprint: number; seen: string[] };
