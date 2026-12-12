// Post-game review for Chinese chess: the same grading as chess (lib/chess/analysis), with xiangqi's own
// sacrifices, named checkmates and opening names. Pure: the engine's numbers come in.
import { MATE, ONLY_MOVE_GAP, clamp, gradeFor, lossFor, type Grade, type MoveReview, type PositionEval } from "../chess/analysis";
import type { Side } from "../chess/settings";
import { wxf } from "./notation";
import { Game, PIECE_VALUE, applyMove, fileOf, inCheck, legalMoves, moveUci, parseFen, rankOf, squareName, type Board, type Move, type Position } from "./rules";

const other = (s: Side): Side => (s === "w" ? "b" : "w");

/** The evaluation of a position the game ended in, which needs no engine; null when the game goes on. */
export function xqFinalEval(game: Game): PositionEval | null {
  const end = game.end();
  if (!end) return null;
  return { best: null, score: end.winner === null ? 0 : end.winner === "w" ? MATE : -MATE };
}

/** The squares `by`'s pieces could move to (capture on) in `p`, whoever is to move. */
function reachable(p: Position, by: Side, square: number): Move[] {
  return legalMoves({ ...p, turn: by }).filter((m) => m.to === square);
}

/**
 * Whether a move offers material: a horse, cannon or chariot that can now be taken — for free, or by something
 * worth less — and that captured nothing worth as much as itself.
 */
export function isXqSacrifice(move: Move, after: Position): boolean {
  const v = PIECE_VALUE[move.piece.type];
  if (v < 4) return false;
  if (move.captured && PIECE_VALUE[move.captured.type] >= v) return false;
  const attackers = reachable(after, other(move.piece.color), move.to);
  if (!attackers.length) return false;
  // Defended: could the mover take back on that square if an enemy piece stood there?
  const board: Board = after.board.slice();
  board[move.to] = { type: "p", color: other(move.piece.color) };
  const defended = reachable({ ...after, board }, move.piece.color, move.to).length > 0;
  const cheapest = Math.min(...attackers.map((m) => PIECE_VALUE[m.piece.type]));
  return !defended || cheapest < v;
}

/** The one piece between two squares on a file or rank, or null if there are none or several. */
function screenBetween(b: Board, a: number, c: number): number | null {
  const step = fileOf(a) === fileOf(c) ? 9 : 1;
  const [lo, hi] = a < c ? [a, c] : [c, a];
  const between = [];
  for (let s = lo + step; s < hi; s += step) if (b[s]) between.push(s);
  return between.length === 1 ? between[0] : null;
}

/** The name of a well-known checkmate, given the position right after the mating move. */
export function xqMateName(after: Position, mover: Side): string | null {
  const loser = other(mover);
  if (legalMoves(after).length || !inCheck(after)) return null;
  const general = after.board.findIndex((x) => x?.type === "k" && x.color === loser);
  const checkers = reachable(after, mover, general);
  const cannons = checkers.filter((m) => m.piece.type === "c");
  if (checkers.length === 1 && cannons.length === 1) {
    const screen = screenBetween(after.board, cannons[0].from, general);
    const piece = screen === null ? null : after.board[screen];
    if (piece?.color === mover && piece.type === "c") return "Double cannon mate (重炮)";
    if (piece?.color === mover && piece.type === "n") return "Horse-behind-cannon mate (馬後炮)";
    if (piece?.color === loser && piece.type === "a") return "Smothered mate (悶宮)";
  }
  if (!checkers.length) return "Facing generals (對面笑)";
  return null;
}

/** Notes about a move worth knowing by name. */
export function xqMoveNotes(before: Position, move: Move, after: Position): string[] {
  const notes: string[] = [];
  const own = (sq: number, s: Side) => (s === "w" ? rankOf(sq) <= 5 : rankOf(sq) >= 6);
  if (move.piece.type === "p" && own(move.from, move.piece.color) && !own(move.to, move.piece.color)) notes.push("Soldier crosses the river and can now move sideways");
  const mate = xqMateName(after, move.piece.color);
  if (mate) notes.push(mate);
  else if (!legalMoves(after).length) notes.push("No moves left: in Chinese chess that loses");
  void before;
  return notes;
}

const RED_OPENINGS: [RegExp, string][] = [
  [/^C[28]\.5$/, "Central Cannon (中炮)"],
  [/^P[37]\+1$/, "Pawn Opening (仙人指路)"],
  [/^E[37]\+5$/, "Elephant Opening (飛相局)"],
  [/^H[28]\+[37]$/, "Horse Opening (起馬局)"],
  [/^C(2\.6|8\.4)$/, "Cross-Palace Cannon (過宮炮)"],
  [/^C(2\.4|8\.6)$/, "Palace Corner Cannon (士角炮)"],
];

/**
 * The opening each move reaches, by its WXF notation: Red's first move names the opening, and a few well-known
 * replies to the central cannon name the defence. Null where nothing new is named.
 */
export function xqOpenings(notes: string[]): (string | null)[] {
  const out: (string | null)[] = notes.map(() => null);
  const first = notes[0];
  if (!first) return out;
  out[0] = RED_OPENINGS.find(([re]) => re.test(first))?.[1] ?? null;
  if (/^C[28]\.5$/.test(first)) {
    const reply = notes[1];
    if (reply && /^C[28]\.5$/.test(reply)) out[1] = reply[1] !== first[1] ? "Central Cannon vs Same Direction Cannons (順炮)" : "Central Cannon vs Opposite Direction Cannons (列炮)";
    // Both Black horses out in its first three moves, with no cannon to the centre: the screen horses.
    const black = [1, 3, 5].map((i) => notes[i]).filter(Boolean);
    const horses = black.filter((n) => /^H[28]\+[37]$/.test(n)).map((n) => n[1]);
    if (!black.some((n) => /^C[28]\.5$/.test(n)) && horses.includes("2") && horses.includes("8")) {
      const at = [1, 3, 5].find((i) => /^H[28]\+[37]$/.test(notes[i] ?? "") && [1, 3, 5].filter((j) => j <= i && /^H[28]\+[37]$/.test(notes[j] ?? "")).length === 2)!;
      out[at] = "Central Cannon vs Screen Horses (屏風馬)";
    }
  }
  if (/^P[37]\+1$/.test(first) && notes[1] && /^P[37]\+1$/.test(notes[1])) out[1] = "Two Pawns (對兵局)";
  return out;
}

/**
 * The whole game reviewed. `evals[i]` is the engine's view of the position after `i` moves (0 is the start), with
 * scores for Red; undefined while still being worked out. Moves are written in WXF.
 */
export function reviewXqGame(moves: string[], evals: (PositionEval | undefined)[]): MoveReview[] {
  const game = new Game(undefined, moves);
  const notes = game.moves.map((m, i) => wxf(game.positions[i], m));
  const openings = xqOpenings(notes);
  return game.moves.map((move, i) => {
    const before = game.positions[i];
    const after = game.positions[i + 1];
    const uci = moves[i];
    const side = move.piece.color;
    const e0 = evals[i];
    const e1 = evals[i + 1];
    let grade: Grade | null = null;
    let loss = 0;
    let better: MoveReview["better"] = null;
    if (e0 && e1) {
      const playedBest = e0.best === uci;
      loss = playedBest ? 0 : lossFor(side, e0.score, e1.score);
      grade = gradeFor(loss, playedBest);
      const mover = (n: number) => clamp(side === "w" ? n : -n);
      const previous = i > 0 ? game.moves[i - 1] : null;
      if (grade === "best" && isXqSacrifice(move, after) && mover(e0.score) < 800 && mover(e1.score) > -100) grade = "brilliant";
      else if (
        playedBest &&
        e0.second != null &&
        mover(e0.score) - mover(e0.second) >= ONLY_MOVE_GAP &&
        mover(e0.score) < 700 &&
        !(previous?.captured && previous.to === move.to)
      )
        grade = "great";
      if (!playedBest && e0.best && grade !== "best") {
        const alt = legalMoves(before).find((m) => moveUci(m) === e0.best);
        if (alt) better = { uci: e0.best, san: wxf(before, alt) };
      }
    }
    return { ply: i + 1, side, uci, san: notes[i], grade, loss, better, opening: openings[i], notes: xqMoveNotes(before, move, after) };
  });
}

/** A line of UCI moves from `fen` in WXF with move numbers, up to `maxMoves` full moves; stops at an illegal move. */
export function xqLine(fen: string, uci: string[], maxMoves = 20): { uci: string; san: string; no: string | null }[] {
  let p = parseFen(fen);
  let no = p.fullmoves;
  const out: { uci: string; san: string; no: string | null }[] = [];
  for (const u of uci.slice(0, maxMoves * 2)) {
    const m = legalMoves(p).find((x) => moveUci(x) === u);
    if (!m) break;
    const red = p.turn === "w";
    out.push({ uci: u, san: wxf(p, m), no: red ? `${no}.` : out.length === 0 ? `${no}...` : null });
    if (!red) no++;
    p = applyMove(p, m);
  }
  return out;
}

export { squareName };
