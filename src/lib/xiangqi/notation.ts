// WXF notation, the usual way to write xiangqi moves in English: piece, file, direction, then a file or a
// distance. "C2.5" cannon on file 2 moves sideways to file 5; "H8+7" horse on file 8 forward to file 7; "R1+3"
// chariot on file 1 forward 3. Files are counted from each player's own right: Red's file 1 is "i", Black's is "a".
import type { Side } from "../chess/settings";
import { fileOf, rankOf, type Move, type PieceType, type Position } from "./rules";

const LETTER: Record<PieceType, string> = { k: "K", a: "A", b: "E", n: "H", r: "R", c: "C", p: "P" };
/** Chinese names, Red then Black. */
export const CHINESE: Record<PieceType, [string, string]> = {
  k: ["帥", "將"],
  a: ["仕", "士"],
  b: ["相", "象"],
  n: ["傌", "馬"],
  r: ["俥", "車"],
  c: ["炮", "砲"],
  p: ["兵", "卒"],
};
export const PIECE_NAME: Record<PieceType, string> = { k: "general", a: "advisor", b: "elephant", n: "horse", r: "chariot", c: "cannon", p: "soldier" };

/** A file number as the mover counts it, 1–9 from their right. */
export const wxfFile = (file: number, side: Side) => (side === "w" ? 9 - file : file + 1);

export function wxf(p: Position, m: Move): string {
  const side = m.piece.color;
  const type = m.piece.type;
  const ff = fileOf(m.from);
  const fr = rankOf(m.from);
  const tf = fileOf(m.to);
  const tr = rankOf(m.to);
  // Two or more of the same piece on this file: say front or rear instead of the file number.
  const same = p.board
    .map((x, sq) => (x && x.color === side && x.type === type && fileOf(sq) === ff ? sq : -1))
    .filter((sq) => sq >= 0)
    .sort((a, b) => (side === "w" ? rankOf(b) - rankOf(a) : rankOf(a) - rankOf(b)));
  let where = String(wxfFile(ff, side));
  if (same.length >= 2 && type !== "a" && type !== "b") {
    const i = same.indexOf(m.from);
    where = i === 0 ? "+" : i === same.length - 1 ? "-" : String(wxfFile(ff, side));
  }
  const ahead = side === "w" ? tr - fr : fr - tr;
  const op = ahead > 0 ? "+" : ahead < 0 ? "-" : ".";
  const straight = type === "k" || type === "r" || type === "c" || type === "p";
  const arg = op === "." || !straight ? wxfFile(tf, side) : Math.abs(ahead);
  return LETTER[type] + where + op + arg;
}

/** WXF for every move of a game, given the positions before each. */
export function wxfLine(positions: Position[], moves: Move[]): string[] {
  return moves.map((m, i) => wxf(positions[i], m));
}
