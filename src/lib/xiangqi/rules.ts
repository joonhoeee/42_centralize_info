// Xiangqi (Chinese chess) rules: the board, legal moves, check, and how a game ends. Pure and dependency-free so
// the server can check every move of a live game. Positions and moves use Fairy-Stockfish's notation:
//   FEN  "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1" (rank 10 first)
//   move "h3e3", "b10c8" (files a–i from Red's left, ranks 1–10 from Red's side)
// Red is "w" and moves first; Black is "b". Letters: k general, a advisor, b elephant, n horse, r chariot,
// c cannon, p soldier. Upper case is Red.
import type { Side } from "../chess/settings";

export type PieceType = "k" | "a" | "b" | "n" | "r" | "c" | "p";
export type Piece = { type: PieceType; color: Side };
/** 90 squares, index = (rank - 1) * 9 + file, file 0 = a, rank 1 = Red's back rank. */
export type Board = (Piece | null)[];
export type Position = { board: Board; turn: Side; halfmoves: number; fullmoves: number };
export type Move = { from: number; to: number; piece: Piece; captured: Piece | null };

export const START_FEN = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
export const FILES = "abcdefghi";
export const PIECE_VALUE: Record<PieceType, number> = { k: 0, a: 2, b: 2, n: 4, r: 9, c: 4.5, p: 1 };

const other = (s: Side): Side => (s === "w" ? "b" : "w");
export const fileOf = (sq: number) => sq % 9;
export const rankOf = (sq: number) => Math.floor(sq / 9) + 1;
const at = (file: number, rank: number) => (file < 0 || file > 8 || rank < 1 || rank > 10 ? -1 : (rank - 1) * 9 + file);

export const squareName = (sq: number) => FILES[fileOf(sq)] + rankOf(sq);
export function parseSquare(name: string): number {
  const m = /^([a-i])(10|[1-9])$/.exec(name);
  return m ? at(FILES.indexOf(m[1]), Number(m[2])) : -1;
}

export const UCI = /^([a-i](?:10|[1-9]))([a-i](?:10|[1-9]))$/;
export const moveUci = (m: { from: number; to: number }) => squareName(m.from) + squareName(m.to);

export function parseFen(fen: string): Position {
  const [placement, turn = "w", , , half = "0", full = "1"] = fen.trim().split(/\s+/);
  const rows = placement.split("/");
  if (rows.length !== 10) throw new Error("A xiangqi FEN has 10 ranks.");
  const board: Board = new Array(90).fill(null);
  rows.forEach((row, i) => {
    const rank = 10 - i;
    let file = 0;
    for (const ch of row.match(/\d+|[a-zA-Z]/g) ?? []) {
      if (/\d/.test(ch)) {
        file += Number(ch);
        continue;
      }
      const type = ch.toLowerCase() as PieceType;
      if (!"kabnrcp".includes(type) || file > 8) throw new Error(`Bad FEN piece "${ch}".`);
      board[at(file, rank)] = { type, color: ch === type ? "b" : "w" };
      file++;
    }
    if (file !== 9) throw new Error("Each FEN rank must have 9 files.");
  });
  if (turn !== "w" && turn !== "b") throw new Error("Bad side to move.");
  return { board, turn, halfmoves: Number(half) || 0, fullmoves: Number(full) || 1 };
}

export function toFen(p: Position): string {
  const rows: string[] = [];
  for (let rank = 10; rank >= 1; rank--) {
    let row = "";
    let empty = 0;
    for (let file = 0; file < 9; file++) {
      const piece = p.board[at(file, rank)];
      if (!piece) {
        empty++;
        continue;
      }
      if (empty) row += empty;
      empty = 0;
      row += piece.color === "w" ? piece.type.toUpperCase() : piece.type;
    }
    rows.push(row + (empty ? empty : ""));
  }
  return `${rows.join("/")} ${p.turn} - - ${p.halfmoves} ${p.fullmoves}`;
}

const inPalace = (sq: number, color: Side) => {
  const f = fileOf(sq);
  const r = rankOf(sq);
  return f >= 3 && f <= 5 && (color === "w" ? r <= 3 : r >= 8);
};
const ownHalf = (sq: number, color: Side) => (color === "w" ? rankOf(sq) <= 5 : rankOf(sq) >= 6);
const ORTHO: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAG: [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
/** Horse moves: [leg file step, leg rank step, destination file step, destination rank step]. */
const HORSE: [number, number, number, number][] = [
  [0, 1, -1, 2],
  [0, 1, 1, 2],
  [0, -1, -1, -2],
  [0, -1, 1, -2],
  [1, 0, 2, -1],
  [1, 0, 2, 1],
  [-1, 0, -2, -1],
  [-1, 0, -2, 1],
];

/** Every move by the side to move that obeys how the pieces move, ignoring whether the general is left in check. */
function pseudoMoves(p: Position, color: Side = p.turn): Move[] {
  const out: Move[] = [];
  const b = p.board;
  const add = (from: number, to: number) => {
    if (to < 0) return;
    const target = b[to];
    if (target && target.color === color) return;
    out.push({ from, to, piece: b[from]!, captured: target });
  };
  for (let sq = 0; sq < 90; sq++) {
    const piece = b[sq];
    if (!piece || piece.color !== color) continue;
    const f = fileOf(sq);
    const r = rankOf(sq);
    switch (piece.type) {
      case "k":
        for (const [df, dr] of ORTHO) {
          const to = at(f + df, r + dr);
          if (to >= 0 && inPalace(to, color)) add(sq, to);
        }
        break;
      case "a":
        for (const [df, dr] of DIAG) {
          const to = at(f + df, r + dr);
          if (to >= 0 && inPalace(to, color)) add(sq, to);
        }
        break;
      case "b":
        for (const [df, dr] of DIAG) {
          const eye = at(f + df, r + dr);
          const to = at(f + 2 * df, r + 2 * dr);
          if (to >= 0 && !b[eye] && ownHalf(to, color)) add(sq, to);
        }
        break;
      case "n":
        for (const [lf, lr, df, dr] of HORSE) {
          const leg = at(f + lf, r + lr);
          if (leg >= 0 && !b[leg]) add(sq, at(f + df, r + dr));
        }
        break;
      case "r":
        for (const [df, dr] of ORTHO) {
          for (let k = 1; ; k++) {
            const to = at(f + df * k, r + dr * k);
            if (to < 0) break;
            add(sq, to);
            if (b[to]) break;
          }
        }
        break;
      case "c":
        for (const [df, dr] of ORTHO) {
          let jumped = false;
          for (let k = 1; ; k++) {
            const to = at(f + df * k, r + dr * k);
            if (to < 0) break;
            if (!jumped) {
              if (b[to]) jumped = true;
              else add(sq, to);
            } else if (b[to]) {
              if (b[to]!.color !== color) add(sq, to);
              break;
            }
          }
        }
        break;
      case "p": {
        const forward = color === "w" ? 1 : -1;
        add(sq, at(f, r + forward));
        if (!ownHalf(sq, color)) {
          add(sq, at(f - 1, r));
          add(sq, at(f + 1, r));
        }
        break;
      }
    }
  }
  return out;
}

function generalOf(b: Board, color: Side): number {
  return b.findIndex((x) => x?.type === "k" && x.color === color);
}

/** Whether `color`'s general is attacked, counting the two generals facing each other on an open file. */
export function inCheckFor(p: Position, color: Side): boolean {
  const king = generalOf(p.board, color);
  if (king < 0) return true;
  const enemy = other(color);
  // Facing generals: the enemy general "attacks" along an open file.
  const theirs = generalOf(p.board, enemy);
  if (theirs >= 0 && fileOf(theirs) === fileOf(king)) {
    const [lo, hi] = theirs < king ? [theirs, king] : [king, theirs];
    let blocked = false;
    for (let s = lo + 9; s < hi; s += 9) if (p.board[s]) blocked = true;
    if (!blocked) return true;
  }
  return pseudoMoves(p, enemy).some((m) => m.to === king);
}

export const inCheck = (p: Position) => inCheckFor(p, p.turn);

/** The position after a move (not checked for legality). */
export function applyMove(p: Position, m: { from: number; to: number }): Position {
  const board = p.board.slice();
  const captured = board[m.to];
  board[m.to] = board[m.from];
  board[m.from] = null;
  return {
    board,
    turn: other(p.turn),
    halfmoves: captured ? 0 : p.halfmoves + 1,
    fullmoves: p.turn === "b" ? p.fullmoves + 1 : p.fullmoves,
  };
}

/** Every legal move for the side to move. */
export function legalMoves(p: Position): Move[] {
  return pseudoMoves(p).filter((m) => !inCheckFor(applyMove(p, m), p.turn));
}

/** Counts move paths `depth` plies deep: the standard test for move generators. */
export function perft(p: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves = legalMoves(p);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(applyMove(p, m), depth - 1);
  return n;
}

/** Whether a side has nothing that can ever attack the other general: only its general, advisors and elephants. */
export function cannotAttack(p: Position, color: Side): boolean {
  return p.board.every((x) => !x || x.color !== color || x.type === "k" || x.type === "a" || x.type === "b");
}

export type XqEndReason = "checkmate" | "stalemate" | "perpetual-check" | "repetition" | "material" | "no-capture";
export type XqEnd = { winner: Side | null; reason: XqEndReason };

/** Moves without a capture after which the game is drawn (60 each). */
export const NO_CAPTURE_PLIES = 120;

/** A game: the start, the moves (UCI), and every position along the way. Throws on an illegal move. */
export class Game {
  positions: Position[];
  moves: Move[] = [];
  constructor(fen = START_FEN, uci: string[] = []) {
    this.positions = [parseFen(fen)];
    for (const u of uci) this.play(u);
  }
  get position() {
    return this.positions[this.positions.length - 1];
  }
  get turn() {
    return this.position.turn;
  }
  fen() {
    return toFen(this.position);
  }
  legal() {
    return legalMoves(this.position);
  }
  /** Plays a move given in UCI; throws if it isn't legal. */
  play(uci: string): Move {
    const m = UCI.exec(uci);
    const from = m ? parseSquare(m[1]) : -1;
    const to = m ? parseSquare(m[2]) : -1;
    const move = this.legal().find((x) => x.from === from && x.to === to);
    if (!move) throw new Error(`Illegal move ${uci}`);
    this.moves.push(move);
    this.positions.push(applyMove(this.position, move));
    return move;
  }
  inCheck() {
    return inCheck(this.position);
  }
  /** How the game has ended, or null while it goes on. */
  end(): XqEnd | null {
    const p = this.position;
    if (!legalMoves(p).length) return { winner: other(p.turn), reason: inCheck(p) ? "checkmate" : "stalemate" };
    if (cannotAttack(p, "w") && cannotAttack(p, "b")) return { winner: null, reason: "material" };
    const rep = this.repetition();
    if (rep) return rep;
    if (p.halfmoves >= NO_CAPTURE_PLIES) return { winner: null, reason: "no-capture" };
    return null;
  }
  /**
   * The same position for the third time. If one side checked with every move in between and the other didn't,
   * the side giving perpetual check loses; otherwise it's a draw. (A simplification of the full Asian rules.)
   */
  repetition(): XqEnd | null {
    const keys = this.positions.map((p) => toFen(p).split(" ").slice(0, 2).join(" "));
    const last = keys[keys.length - 1];
    const seen = keys.map((k, i) => (k === last ? i : -1)).filter((i) => i >= 0);
    if (seen.length < 3) return null;
    const start = seen[seen.length - 3];
    const checking: Record<Side, boolean> = { w: true, b: true };
    for (let i = start + 1; i < this.positions.length; i++) {
      const mover = this.positions[i - 1].turn;
      if (!inCheck(this.positions[i])) checking[mover] = false;
    }
    if (checking.w !== checking.b) return { winner: checking.w ? "b" : "w", reason: "perpetual-check" };
    return { winner: null, reason: "repetition" };
  }
}

/** The pieces each side has lost, most valuable first, and the points lead. */
export function capturedPieces(p: Position): { captured: Record<Side, PieceType[]>; advantage: Record<Side, number> } {
  const START: Record<PieceType, number> = { k: 1, a: 2, b: 2, n: 2, r: 2, c: 2, p: 5 };
  const ORDER: PieceType[] = ["r", "c", "n", "b", "a", "p"];
  const count = (color: Side) => {
    const c: Record<string, number> = {};
    for (const x of p.board) if (x && x.color === color) c[x.type] = (c[x.type] ?? 0) + 1;
    return c;
  };
  const lost = (color: Side) => {
    const c = count(color);
    return ORDER.flatMap((t) => Array<PieceType>(Math.max(0, START[t] - (c[t] ?? 0))).fill(t));
  };
  const points = (color: Side) => p.board.reduce((n, x) => n + (x && x.color === color ? PIECE_VALUE[x.type] : 0), 0);
  const diff = points("w") - points("b");
  return { captured: { w: lost("b"), b: lost("w") }, advantage: { w: Math.max(0, Math.round(diff)), b: Math.max(0, Math.round(-diff)) } };
}
