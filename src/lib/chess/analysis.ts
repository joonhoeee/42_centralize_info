// Post-game review: grades each move against the engine's evaluation, names the opening, and calls out
// well-known patterns (named checkmates, castling, en passant, promotions). Pure: the engine's numbers come in.
import { Chess, type Move, type Square } from "chess.js";
import type { Side } from "./settings";

export const MATE = 100_000;
/** Scores beyond this are treated as "winning" when measuring a mistake, so mate-in-3 vs mate-in-5 isn't one. */
const CAP = 1000;

/**
 * The engine's view of one position: its best move, the score in centipawns for White, and the score of the
 * second-best move (also for White; null when there is only one legal move or it isn't known).
 */
export type PositionEval = { best: string | null; score: number; second?: number | null };

export type Grade = "brilliant" | "great" | "book" | "best" | "good" | "inaccuracy" | "mistake" | "blunder";
export const GRADE_LABEL: Record<Grade, string> = {
  brilliant: "Brilliant",
  great: "Great",
  book: "Book",
  best: "Best",
  good: "Good",
  inaccuracy: "Inaccuracy",
  mistake: "Mistake",
  blunder: "Blunder",
};

export type MoveReview = {
  ply: number;
  side: Side;
  uci: string;
  san: string;
  /** Null until the engine has looked at the positions before and after. */
  grade: Grade | null;
  /** Centipawns lost compared with the best move. */
  loss: number;
  /** The engine's best move here, in UCI and SAN, when it differs from the move played. */
  better: { uci: string; san: string } | null;
  /** The opening this move reaches, when it is a named position. */
  opening: string | null;
  /** Well-known things about the move: "Castles kingside", "Smothered mate", … */
  notes: string[];
};

/**
 * The key the opening list is stored under: the first four FEN fields. The list maps every position on a named
 * line to its name, or to "" for a position partway along one that has no name of its own (still book).
 */
export const openingKey = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

/** A score for the side to move turned into one for White. */
export const forWhite = (score: number, turn: Side) => (turn === "w" ? score : -score);

/** The evaluation of a position the game ended in, which needs no engine; null when the game goes on. */
export function finalEval(chess: Chess): PositionEval | null {
  if (chess.isCheckmate()) return { best: null, score: chess.turn() === "w" ? -MATE : MATE };
  if (chess.isGameOver()) return { best: null, score: 0 };
  return null;
}

export const clamp = (n: number) => Math.max(-CAP, Math.min(CAP, n));

/** How much `side` lost by going from `before` to `after` (both scores for White). */
export function lossFor(side: Side, before: number, after: number): number {
  const sign = side === "w" ? 1 : -1;
  return Math.max(0, clamp(before * sign) - clamp(after * sign));
}

export function gradeFor(loss: number, playedBest: boolean): Grade {
  if (playedBest || loss <= 15) return "best";
  if (loss <= 60) return "good";
  if (loss <= 120) return "inaccuracy";
  if (loss <= 300) return "mistake";
  return "blunder";
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/**
 * Whether a move offers material: the piece that moved (a knight or more) can be taken, either for free or by
 * something worth less, and what it captured (if anything) was worth less than itself.
 */
export function isSacrifice(move: Move, after: Chess): boolean {
  const v = VALUE[move.promotion ?? move.piece];
  if (v < 3 || v >= 100) return false;
  if (move.captured && VALUE[move.captured] >= v) return false;
  const attackers = after.attackers(move.to, move.color === "w" ? "b" : "w");
  if (!attackers.length) return false;
  const defended = after.attackers(move.to, move.color).length > 0;
  const cheapest = Math.min(...attackers.map((s) => VALUE[after.get(s)!.type]));
  return !defended || cheapest < v;
}

/** A gap this big between the best and the second-best move makes finding the best one "Great". */
export const ONLY_MOVE_GAP = 150;

const around = (sq: Square): Square[] => {
  const f = sq.charCodeAt(0);
  const r = Number(sq[1]);
  const out: Square[] = [];
  for (const df of [-1, 0, 1])
    for (const dr of [-1, 0, 1]) {
      const nf = f + df;
      const nr = r + dr;
      if ((df || dr) && nf >= 97 && nf <= 104 && nr >= 1 && nr <= 8) out.push((String.fromCharCode(nf) + nr) as Square);
    }
  return out;
};

/** The name of a well-known checkmate, given the position right after the mating move. */
export function mateName(chess: Chess, move: Move, ply: number): string | null {
  if (!chess.isCheckmate()) return null;
  if (ply === 4) return "Fool's Mate";
  if (ply <= 11 && move.piece === "q" && move.captured && (move.to === "f7" || move.to === "f2")) return "Scholar's Mate";
  const loser = chess.turn();
  const king = chess.board().flat().find((p) => p?.type === "k" && p.color === loser)!.square;
  const checkers = chess.attackers(king, loser === "w" ? "b" : "w").map((square) => ({ square, type: chess.get(square)!.type }));
  const neighbours = around(king);
  const ownOn = (s: Square) => chess.get(s)?.color === loser;
  if (checkers.length === 1 && checkers[0].type === "n" && neighbours.every(ownOn)) return "Smothered mate";
  const home = loser === "w" ? "1" : "8";
  const ahead = loser === "w" ? "2" : "7";
  if (
    king[1] === home &&
    checkers.some((c) => (c.type === "r" || c.type === "q") && c.square[1] === home) &&
    neighbours.filter((s) => s[1] === ahead).every(ownOn)
  )
    return "Back-rank mate";
  return null;
}

const PROMOTED: Record<string, string> = { q: "queen", r: "rook", b: "bishop", n: "knight" };

/** Notes about a move worth knowing by name. */
export function moveNotes(move: Move, after: Chess, ply: number): string[] {
  const notes: string[] = [];
  if (move.flags.includes("k")) notes.push("Castles kingside");
  if (move.flags.includes("q")) notes.push("Castles queenside");
  if (move.flags.includes("e")) notes.push("En passant");
  if (move.promotion) notes.push(move.promotion === "q" ? "Promotes to a queen" : `Underpromotion to a ${PROMOTED[move.promotion]}`);
  const mate = mateName(after, move, ply);
  if (mate) notes.push(mate);
  return notes;
}

const toUci = (m: Move) => m.from + m.to + (m.promotion ?? "");

/**
 * The whole game reviewed. `evals[i]` is the engine's view of the position after `i` moves (0 is the start),
 * undefined while still being worked out. `openings` maps `openingKey` → "ECO Name".
 */
export function reviewGame(moves: string[], evals: (PositionEval | undefined)[], openings: Record<string, string>): MoveReview[] {
  const chess = new Chess();
  let inBook = true;
  let previous: Move | null = null;
  return moves.map((uci, i) => {
    const before = chess.fen();
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    const named = openings[openingKey(chess.fen())];
    const opening = named || null;
    inBook = inBook && named !== undefined;
    const e0 = evals[i];
    const e1 = evals[i + 1];
    let grade: Grade | null = null;
    let loss = 0;
    let better: MoveReview["better"] = null;
    if (inBook) grade = "book";
    else if (e0 && e1) {
      const playedBest = e0.best === uci;
      loss = playedBest ? 0 : lossFor(move.color, e0.score, e1.score);
      grade = gradeFor(loss, playedBest);
      const sign = move.color === "w" ? 1 : -1;
      const mover = (n: number) => clamp(n * sign);
      // Brilliant: a sound sacrifice, in a position that wasn't already won, that doesn't leave you losing.
      if (grade === "best" && isSacrifice(move, chess) && mover(e0.score) < 800 && mover(e1.score) > -100) grade = "brilliant";
      // Great: the only good move — everything else was much worse. A plain recapture doesn't count.
      else if (
        playedBest &&
        e0.second != null &&
        mover(e0.score) - mover(e0.second) >= ONLY_MOVE_GAP &&
        mover(e0.score) < 700 &&
        !(previous?.captured && previous.to === move.to)
      )
        grade = "great";
      if (!playedBest && e0.best && grade !== "best") {
        const alt = new Chess(before).move({ from: e0.best.slice(0, 2), to: e0.best.slice(2, 4), promotion: e0.best[4] });
        better = { uci: toUci(alt), san: alt.san };
      }
    }
    previous = move;
    return { ply: i + 1, side: move.color, uci, san: move.san, grade, loss, better, opening, notes: moveNotes(move, chess, i + 1) };
  });
}

/** How many moves of each grade a side made. */
export function gradeCounts(reviews: MoveReview[], side: Side): Record<Grade, number> {
  const out: Record<Grade, number> = { brilliant: 0, great: 0, book: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
  for (const r of reviews) if (r.side === side && r.grade) out[r.grade]++;
  return out;
}

/** The last named opening reached in the game, if any. */
export function openingOf(reviews: MoveReview[]): string | null {
  return reviews.reduce<string | null>((name, r) => r.opening ?? name, null);
}

/** One move of an engine line or a side line, with the move number to print before it (when one is due). */
export type LineMove = { uci: string; san: string; no: string | null };

/**
 * UCI moves from `fen` written out in SAN with move numbers ("13.", or "13..." when Black starts), up to
 * `maxMoves` full moves. Stops early at a move that isn't legal (an engine line from a stale position).
 */
export function lineSan(fen: string, uci: string[], maxMoves = 20): LineMove[] {
  const chess = new Chess(fen);
  let no = Number(fen.split(" ")[5] ?? 1);
  const out: LineMove[] = [];
  for (const m of uci.slice(0, maxMoves * 2)) {
    const white = chess.turn() === "w";
    let move: Move;
    try {
      move = chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    } catch {
      break;
    }
    out.push({ uci: m, san: move.san, no: white ? `${no}.` : out.length === 0 ? `${no}...` : null });
    if (!white) no++;
  }
  return out;
}

/** How full the eval bar is for White, 0–100: half at level, filling towards 100 as White gets ahead. */
export function whiteShare(score: number): number {
  if (Math.abs(score) > MATE - 1000) return score > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-score / 250));
}

/** The last named opening the game passes through, or null. `openings` is the list `reviewGame` uses. */
export function openingName(moves: string[], openings: Record<string, string>): string | null {
  const chess = new Chess();
  let name: string | null = null;
  for (const m of moves.slice(0, 40)) {
    chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    const n = openings[openingKey(chess.fen())];
    if (n === undefined) break;
    if (n) name = n;
  }
  return name;
}
