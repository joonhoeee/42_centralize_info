// The Train section's material: endgame drills played against full-strength Stockfish, and opening lines to
// practise. Checked by tests/chess-training.test.ts.
import { Chess } from "chess.js";
import type { Side } from "./settings";

export type DrillGoal = "mate" | "promote" | "draw";

export type Drill = {
  id: string;
  title: string;
  blurb: string;
  fen: string;
  goal: DrillGoal;
  /** Your moves allowed: to mate or promote within, or to survive for (draw). */
  limit: number;
};

export const DRILLS: Drill[] = [
  { id: "kq", title: "Queen checkmate", blurb: "King and queen against a lone king. Push it to the edge, then mate.", fen: "8/8/8/4k3/8/8/8/3QK3 w - - 0 1", goal: "mate", limit: 20 },
  { id: "rr", title: "Two-rook ladder", blurb: "Two rooks take turns checking the king up the board.", fen: "8/8/3k4/8/8/8/8/R3K2R w - - 0 1", goal: "mate", limit: 15 },
  { id: "kr", title: "Rook checkmate", blurb: "King and rook: use your king to help box the other one in.", fen: "8/8/8/4k3/8/8/8/R3K3 w - - 0 1", goal: "mate", limit: 35 },
  { id: "kp-win", title: "Win with king and pawn", blurb: "Your king leads the way. Promote the pawn and keep the new queen.", fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1", goal: "promote", limit: 15 },
  { id: "kp-draw", title: "Hold the draw", blurb: "Only a king against king and pawn. Stay in front of the pawn and use the opposition.", fen: "8/8/8/4k3/4p3/8/8/4K3 w - - 0 1", goal: "draw", limit: 30 },
];

export type DrillState = "playing" | "won" | "lost";

/**
 * Where a drill stands after the moves so far. `yourMoves` counts the learner's moves. Checked after each move
 * by either side.
 */
export function drillState(drill: Drill, moves: string[]): { state: DrillState; reason: string } {
  const you: Side = drill.fen.split(" ")[1] as Side;
  const chess = new Chess(drill.fen);
  let promoted = false;
  for (const m of moves) {
    const mv = chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    if (mv.promotion && mv.color === you) promoted = true;
  }
  const yourMoves = Math.ceil(moves.length / 2);
  const queens = (side: Side) =>
    chess
      .board()
      .flat()
      .filter((p) => p?.type === "q" && p.color === side).length;
  const drawn = chess.isDraw() || chess.isStalemate();

  if (drill.goal === "mate") {
    if (chess.isCheckmate()) return chess.turn() === you ? { state: "lost", reason: "You were checkmated." } : { state: "won", reason: `Checkmate in ${yourMoves} move${yourMoves === 1 ? "" : "s"}!` };
    if (drawn) return { state: "lost", reason: chess.isStalemate() ? "Stalemate: the king had no moves but wasn't in check. That's a draw." : "The game was drawn." };
    if (yourMoves >= drill.limit && chess.turn() === you) return { state: "lost", reason: `Out of moves: mate within ${drill.limit}.` };
    return { state: "playing", reason: "" };
  }
  if (drill.goal === "promote") {
    // Won once you've promoted and the opponent has had its reply without taking the new queen.
    if (promoted && chess.turn() === you) return queens(you) > 0 ? { state: "won", reason: "Promoted, and the queen is safe." } : { state: "lost", reason: "The new queen was captured." };
    if (drawn) return { state: "lost", reason: "The game was drawn: the pawn can't promote any more." };
    if (yourMoves >= drill.limit && chess.turn() === you) return { state: "lost", reason: `Out of moves: promote within ${drill.limit}.` };
    return { state: "playing", reason: "" };
  }
  // draw: survive without letting the pawn promote.
  const them: Side = you === "w" ? "b" : "w";
  if (chess.isCheckmate() || queens(them) > 0) return { state: "lost", reason: "The pawn got through and promoted." };
  if (drawn) return { state: "won", reason: chess.isStalemate() ? "Stalemate: a draw. Well held!" : "A draw. Well held!" };
  if (yourMoves >= drill.limit && chess.turn() === you) return { state: "won", reason: `You held for ${drill.limit} moves. That's a draw.` };
  return { state: "playing", reason: "" };
}

/** One move of an opening line, in SAN, with why it's played. */
export type LineMove = { san: string; note: string };

export type OpeningLine = {
  id: string;
  name: string;
  side: Side;
  /** One line for the list. */
  blurb: string;
  /** A short description of the opening: its idea, history and the variation shown. */
  about: string;
  moves: LineMove[];
};

const m = (san: string, note: string): LineMove => ({ san, note });

/** Main lines to practise: you play your side's moves, the other side's book moves play themselves. */
export const OPENING_LINES: OpeningLine[] = [
  {
    id: "italian",
    name: "Italian Game",
    side: "w",
    blurb: "Quick development and a bishop aimed at f7.",
    about:
      "One of the oldest openings, played by Italian masters in the 1500s. White develops fast, points the bishop at f7 (Black's weakest square, guarded only by the king) and prepares c3 and d4 to build a big pawn centre. This line is the Giuoco Piano, the \"quiet game\", though it gets lively once d4 lands.",
    moves: [
      m("e4", "Take the centre and open lines for the queen and the light-squared bishop."),
      m("e5", "Black claims an equal share of the centre."),
      m("Nf3", "Develop with a threat: the knight attacks the e5 pawn."),
      m("Nc6", "Black defends e5 while developing a piece."),
      m("Bc4", "The Italian bishop, aimed straight at f7."),
      m("Bc5", "Black mirrors, aiming at White's f2."),
      m("c3", "Prepare d4 to build a full centre, and give the bishop a retreat."),
      m("Nf6", "Black develops and hits e4, counter-attacking at once."),
      m("d4", "Strike in the centre while Black's king is still uncastled."),
      m("exd4", "Black takes, so White can't push d5 with gain of time."),
      m("cxd4", "Recapture towards the centre: two pawns side by side on d4 and e4."),
      m("Bb4+", "The bishop was attacked, so it steps out with check."),
      m("Nc3", "Block the check while developing. White castles next."),
    ],
  },
  {
    id: "ruy-lopez",
    name: "Ruy Lopez",
    side: "w",
    blurb: "The classic: pressure on the knight that guards e5.",
    about:
      "Named after the 16th-century Spanish priest Ruy López de Segura, and played at every level ever since. The bishop on b5 attacks the knight that defends e5, building slow pressure that lasts deep into the game. This is the Closed Ruy Lopez: both sides castle and manoeuvre around a solid centre.",
    moves: [
      m("e4", "Take the centre."),
      m("e5", "Black matches in the centre."),
      m("Nf3", "Develop and attack e5."),
      m("Nc6", "Black defends e5."),
      m("Bb5", "The Spanish bishop: it attacks the knight that guards e5."),
      m("a6", "The Morphy Defence: Black asks the bishop what it wants."),
      m("Ba4", "Keep the pressure rather than swapping bishop for knight."),
      m("Nf6", "Black develops and attacks e4."),
      m("O-O", "Castle first: taking on e4 would open the e-file against Black's own king."),
      m("Be7", "A calm developing move, preparing to castle."),
      m("Re1", "Defend e4 with the rook, now that it really is attacked."),
      m("b5", "Black drives the bishop off its pressure on c6."),
      m("Bb3", "Retreat to a great diagonal, still aimed at f7."),
      m("d6", "Black shores up e5 and frees the light-squared bishop."),
      m("c3", "Prepare d4, and keep a retreat square for the bishop on c2."),
      m("O-O", "Black's king is safe too."),
      m("h3", "Stop ...Bg4 pinning the knight, so d4 can follow."),
    ],
  },
  {
    id: "qgd",
    name: "Queen's Gambit Declined",
    side: "w",
    blurb: "Offer the c-pawn to win the centre.",
    about:
      "White offers the c-pawn to lure Black's d-pawn away from the centre. Declining with ...e6 keeps a firm grip on d5, at the cost of shutting in Black's light-squared bishop for a while. A favourite of world champions for over a century: solid for Black, steady pressure for White.",
    moves: [
      m("d4", "Take the centre with the queen's pawn, already protected by the queen."),
      m("d5", "Black stops e4 and claims the centre."),
      m("c4", "The gambit: offer a pawn to pull Black's d-pawn off the centre."),
      m("e6", "Black declines and keeps d5 defended, though the c8 bishop is shut in."),
      m("Nc3", "Develop and add pressure on d5."),
      m("Nf6", "Black develops and defends d5 again."),
      m("Bg5", "Pin the knight that defends d5."),
      m("Be7", "Black breaks the pin by putting a piece in between."),
      m("e3", "Free the light-squared bishop and support d4."),
      m("O-O", "Black castles early."),
      m("Nf3", "Develop the last minor piece towards the centre."),
      m("Nbd7", "Black develops, ready to support ...c5 or ...e5 later."),
      m("Rc1", "The rook takes the c-file, where the fight over c4 and d5 will open up."),
    ],
  },
  {
    id: "london",
    name: "London System",
    side: "w",
    blurb: "One solid setup you can play against almost anything.",
    about:
      "A system rather than a sharp line: White sets up the same pieces (bishop on f4, pawns on c3, d4 and e3) against almost anything Black does. Easy to learn and hard to crack, it is hugely popular at club level and with top players who want a quiet, safe game.",
    moves: [
      m("d4", "Take the centre."),
      m("d5", "Black matches."),
      m("Bf4", "The London bishop: out before e3 locks it in."),
      m("Nf6", "Black develops and controls e4."),
      m("e3", "Support d4 and open the other bishop."),
      m("e6", "Solid, opening Black's dark-squared bishop."),
      m("Nf3", "Develop and guard d4 and e5."),
      m("c5", "Black challenges d4 from the side."),
      m("c3", "The London triangle: c3, d4, e3. The centre holds."),
      m("Nc6", "Black adds pressure on d4."),
      m("Nbd2", "Develop, keeping c3 for the pawn."),
      m("Bd6", "Black offers to swap off White's best bishop."),
      m("Bg3", "Keep the bishop: if Black takes, White's h-file opens."),
      m("O-O", "Black castles."),
      m("Bd3", "Aim at Black's king. White castles next."),
    ],
  },
  {
    id: "najdorf",
    name: "Sicilian Najdorf",
    side: "b",
    blurb: "Sharp and ambitious: fight for the centre from the side.",
    about:
      "Black answers e4 from the side, swapping a wing pawn for White's centre pawn and playing to win. The Najdorf, named after Miguel Najdorf, was the favourite of Fischer and Kasparov: sharp, deeply studied and full of counter-attack. White's 6.Be3 here is the English Attack.",
    moves: [
      m("e4", "White takes the centre."),
      m("c5", "The Sicilian: fight for d4 from the side and keep things unbalanced."),
      m("Nf3", "White develops and prepares d4."),
      m("d6", "Control e5 and open the c8 bishop."),
      m("d4", "White opens the centre."),
      m("cxd4", "Trade a wing pawn for a centre pawn, a good deal for Black."),
      m("Nxd4", "White recaptures with the knight."),
      m("Nf6", "Develop with tempo by attacking e4."),
      m("Nc3", "White defends e4."),
      m("a6", "The Najdorf move: keep White's pieces off b5 and prepare ...e5 or ...b5."),
      m("Be3", "The English Attack: White plans f3, Qd2 and castling queenside."),
      m("e5", "Kick the d4 knight and claim the centre."),
      m("Nb3", "The knight retreats."),
      m("Be6", "Develop, control d5 and get ready to castle."),
    ],
  },
  {
    id: "french",
    name: "French Defence",
    side: "b",
    blurb: "A solid pawn chain, then strike back at White's centre.",
    about:
      "Black lets White build a big centre, then attacks it with pawns. The structure is very solid, though the light-squared bishop is often stuck behind it. This is the Winawer Variation, a sharp line where Black pins the c3 knight and gives up the bishop to damage White's pawns.",
    moves: [
      m("e4", "White takes the centre."),
      m("e6", "The French: prepare ...d5 with the pawn already supported."),
      m("d4", "White builds the full centre."),
      m("d5", "Challenge e4 at once."),
      m("Nc3", "White defends e4 by developing."),
      m("Bb4", "The Winawer: pin the knight that defends e4."),
      m("e5", "White closes the centre and gains space."),
      m("c5", "Strike at the base of White's pawn chain, d4."),
      m("a3", "White asks the bishop: take or retreat?"),
      m("Bxc3+", "Take, doubling White's c-pawns."),
      m("bxc3", "White recaptures: doubled pawns, but the bishop pair and an open b-file."),
      m("Ne7", "The knight goes to e7, not f6 (the e5 pawn covers f6), heading for f5 or c6."),
    ],
  },
  {
    id: "caro-kann",
    name: "Caro-Kann Defence",
    side: "b",
    blurb: "Rock-solid, and the light-squared bishop gets out.",
    about:
      "Like the French, Black challenges e4 with ...d5, but prepares it with ...c6 so the light-squared bishop can get out first. Solid and reliable, it was a weapon of world champions Botvinnik and Karpov. This is the Classical Variation, where the bishop comes straight out to f5.",
    moves: [
      m("e4", "White takes the centre."),
      m("c6", "The Caro-Kann: prepare ...d5 without blocking the c8 bishop."),
      m("d4", "White builds the centre."),
      m("d5", "Challenge e4."),
      m("Nc3", "White defends e4."),
      m("dxe4", "Take, releasing the tension."),
      m("Nxe4", "White recaptures with the knight."),
      m("Bf5", "The Classical: the bishop comes out with tempo on the knight."),
      m("Ng3", "White's knight attacks the bishop."),
      m("Bg6", "Retreat, keeping the bishop on its good diagonal."),
      m("h4", "White threatens h5 to chase the bishop."),
      m("h6", "Give the bishop a retreat square on h7."),
      m("Nf3", "White develops."),
      m("Nd7", "Develop, and stop Ne5 hitting the bishop."),
    ],
  },
  {
    id: "kid",
    name: "King's Indian Defence",
    side: "b",
    blurb: "Let White take the centre, then counter-attack it.",
    about:
      "A hypermodern defence: Black lets White build a broad centre, puts the bishop on g7, castles, and then strikes back with ...e5. Fighting and double-edged, it was a favourite of Fischer and Kasparov. This is the Classical Variation.",
    moves: [
      m("d4", "White takes the centre."),
      m("Nf6", "Develop and stop e4 for now."),
      m("c4", "White grabs more space."),
      m("g6", "Prepare to put the bishop on g7."),
      m("Nc3", "White develops and prepares e4."),
      m("Bg7", "The bishop on the long diagonal, aimed at the centre."),
      m("e4", "White builds a big centre."),
      m("d6", "Control e5 and keep a solid structure."),
      m("Nf3", "White develops."),
      m("O-O", "Castle before striking back."),
      m("Be2", "The Classical setup: White develops quietly and castles."),
      m("e5", "The key counter-punch against d4."),
      m("O-O", "White castles."),
      m("Nc6", "Develop and add pressure on d4."),
    ],
  },
];

/** A line's moves in UCI. */
export function lineMoves(line: OpeningLine): string[] {
  const chess = new Chess();
  return line.moves.map(({ san }) => {
    const mv = chess.move(san);
    return mv.from + mv.to + (mv.promotion ?? "");
  });
}

export const FILES = "abcdefgh";
/** A random square name, different from the last one. */
export function randomSquare(rand: () => number = Math.random, not?: string): string {
  for (;;) {
    const sq = FILES[Math.floor(rand() * 8)] + (1 + Math.floor(rand() * 8));
    if (sq !== not) return sq;
  }
}
