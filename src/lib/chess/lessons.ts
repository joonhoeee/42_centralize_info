// The Learn section: short interactive lessons. Each step either explains something on a board or asks for a
// move. Every position and answer here is checked by tests/chess-lessons.test.ts.
import { Chess } from "chess.js";

export type LessonStep =
  | { kind: "read"; text: string; fen?: string; arrows?: [string, string][]; highlight?: string[] }
  | {
      kind: "move";
      text: string;
      fen: string;
      /** The moves accepted (UCI), "mate" for any checkmating move, or "any" for any legal move. */
      accept: string[] | "mate" | "any";
      /** After the first accepted move: the opponent's reply, your next move, and so on (single-answer steps only). */
      line?: string[];
      /** Said when the step is done. */
      done: string;
    };

export type Lesson = { id: string; title: string; blurb: string; steps: LessonStep[] };

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const LESSONS: Lesson[] = [
  {
    id: "pieces",
    title: "How the pieces move",
    blurb: "Each piece and how it moves and captures.",
    steps: [
      {
        kind: "read",
        fen: START,
        text: "Chess is played by two sides, White and Black, on an 8×8 board. White moves first, then the players take turns. Each side starts with a king, a queen, two rooks, two bishops, two knights and eight pawns.",
      },
      { kind: "move", text: "The rook moves any number of squares in a straight line: up, down or sideways. Capture the pawn with your rook.", fen: "7k/8/8/p7/8/8/8/R5K1 w - - 0 1", accept: ["a1a5"], done: "Straight up the file. Rooks love open lines." },
      { kind: "move", text: "The bishop moves diagonally, as far as it likes. Capture the pawn with your bishop.", fen: "7k/8/8/8/4p3/8/8/1B4K1 w - - 0 1", accept: ["b1e4"], done: "A bishop always stays on squares of one colour." },
      { kind: "move", text: "The queen moves like a rook and a bishop together. Capture the pawn with your queen.", fen: "7k/8/8/8/1p6/8/8/4Q1K1 w - - 0 1", accept: ["e1b4"], done: "The queen is the strongest piece: worth about nine pawns." },
      { kind: "move", text: "The knight jumps in an L: two squares one way, then one to the side. It's the only piece that can jump over others. Capture the pawn.", fen: "7k/8/8/8/8/2p5/8/1N4K1 w - - 0 1", accept: ["b1c3"], done: "Knights are tricky: they attack squares the other pieces can't." },
      { kind: "move", text: "The king moves one square in any direction. Take the pawn next to your king.", fen: "7k/8/8/8/8/8/6p1/6K1 w - - 0 1", accept: ["g1g2"], done: "Your king can't move onto a square that's attacked, so keep it safe." },
      { kind: "move", text: "Pawns move straight forward, but capture one square diagonally forward. Capture the black pawn.", fen: "7k/8/8/3p4/4P3/8/8/6K1 w - - 0 1", accept: ["e4d5"], done: "Pawns can move two squares on their very first move." },
    ],
  },
  {
    id: "special",
    title: "Special moves",
    blurb: "Castling, en passant and promotion.",
    steps: [
      { kind: "move", text: "Castling moves your king two squares towards a rook, and the rook jumps over to the other side of it. Castle on either side: move your king two squares.", fen: "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1", accept: ["e1g1", "e1c1"], done: "You can only castle if neither piece has moved, nothing is in between, and your king isn't in, through or into check." },
      { kind: "move", text: "Black's pawn just jumped two squares and landed beside yours. Capture it en passant: move diagonally behind it, as if it had moved one square.", fen: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2", accept: ["e5d6"], done: "En passant is only allowed straight away, on the very next move." },
      { kind: "move", text: "A pawn that reaches the far end becomes any piece you choose, nearly always a queen. Promote your pawn.", fen: "8/4P2k/8/8/8/8/8/4K3 w - - 0 1", accept: ["e7e8q", "e7e8r", "e7e8b", "e7e8n"], done: "A new queen! Pushing pawns in the endgame often wins." },
    ],
  },
  {
    id: "check",
    title: "Check and checkmate",
    blurb: "Getting out of check, and how games are won.",
    steps: [
      { kind: "read", text: "A king that is attacked is in check. You must get out of check at once: move the king, block the attack, or capture the attacker. If you can't, it's checkmate and the game is over.", fen: "4k3/8/8/8/8/8/8/r3K3 w - - 0 1", arrows: [["a1", "e1"]] },
      { kind: "move", text: "Your king is in check from the rook. Move your king out of check.", fen: "4k3/8/8/8/8/8/8/r3K3 w - - 0 1", accept: "any", done: "Safe! Moving the king off the rook's line ends the check." },
      { kind: "move", text: "Your king can't move away this time. Block the check with your knight.", fen: "4k3/8/8/8/8/2N5/3PPP2/r3K3 w - - 0 1", accept: ["c3b1", "c3d1"], done: "Blocked. Putting a piece in the way is often the best defence." },
      { kind: "move", text: "Checkmate in one: the black king is trapped behind its own pawns. Deliver mate.", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", accept: "mate", done: "Back-rank mate! Always give your king an escape square." },
      { kind: "move", text: "Your king helps your queen here. Find the checkmate.", fen: "7k/8/6K1/8/8/8/8/Q7 w - - 0 1", accept: "mate", done: "King and queen together trap the enemy king on the edge." },
      { kind: "move", text: "The black king is surrounded by its own pieces. Find the knight mate.", fen: "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1", accept: "mate", done: "Smothered mate: the king has nowhere to go and only a knight could reach it." },
    ],
  },
  {
    id: "tactics",
    title: "Basic tactics",
    blurb: "Forks, pins, skewers and free pieces.",
    steps: [
      { kind: "move", text: "A piece left unprotected is free. Win the undefended knight.", fen: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", accept: ["d1d5"], done: "Always check: is anything of theirs undefended?" },
      {
        kind: "move",
        text: "A fork attacks two things at once. Jump your knight to check the king and attack the queen at the same time.",
        fen: "q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1",
        accept: ["b5c7"],
        line: ["e8d7", "c7a8"],
        done: "The king had to move, and the queen fell. Knights are the best forkers.",
      },
      { kind: "move", text: "A pin stops a piece moving because something more valuable stands behind it. Pin the knight to the black king with your bishop.", fen: "4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1", accept: ["f1b5"], done: "The knight can't move: that would expose its own king." },
      {
        kind: "move",
        text: "A skewer attacks a valuable piece that must move, exposing what's behind it. Check the king along the file with your rook.",
        fen: "3q4/8/8/3k4/8/8/6K1/7R w - - 0 1",
        accept: ["h1d1"],
        line: ["d5e5", "d1d8"],
        done: "The king stepped aside and the queen behind it was lost.",
      },
    ],
  },
  {
    id: "openings",
    title: "Opening principles",
    blurb: "How to start a game well.",
    steps: [
      { kind: "read", fen: START, text: "Three ideas carry you through most openings: take the centre with your pawns, bring your knights and bishops out, and castle to keep your king safe. Try not to move one piece twice, or bring the queen out early." },
      { kind: "move", text: "Take the centre: push a centre pawn two squares.", fen: START, accept: ["e2e4", "d2d4"], done: "Centre pawns give your pieces room and control key squares." },
      { kind: "move", text: "Develop: bring a knight out towards the centre.", fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", accept: ["g1f3", "b1c3"], done: "Knights belong near the middle, where they reach the most squares." },
      { kind: "move", text: "Your knight and bishop are out. Castle to tuck your king away.", fen: "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", accept: ["e1g1"], done: "Castled: the king is safe and the rook is ready to join in." },
    ],
  },
  {
    id: "endgames",
    title: "Endgame basics",
    blurb: "Active kings, passed pawns and the opposition.",
    steps: [
      { kind: "read", fen: "8/8/8/4k3/8/4K3/4P3/8 w - - 0 1", text: "With fewer pieces left, the king becomes a fighter: bring it to the centre. A pawn with no enemy pawns in its way is a passed pawn, and pushing it is often how endgames are won." },
      { kind: "read", fen: "8/8/4k3/8/4K3/4P3/8/8 b - - 0 1", text: "The kings face each other with one square between them. Whoever has to move must give way: the other side has the opposition. Here Black must move, so White's king will get past.", highlight: ["e4", "e6"] },
      { kind: "move", text: "Your king is in front of your pawn on the sixth rank, so this wins whatever Black does. Step to the side to make way for the pawn.", fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1", accept: ["e6d6", "e6f6"], done: "Next the pawn walks up and promotes. Try the full ending in Train → Endgames." },
    ],
  },
];

/** Whether `uci` completes a lesson step's first move. */
export function acceptsMove(step: Extract<LessonStep, { kind: "move" }>, uci: string): boolean {
  const chess = new Chess(step.fen);
  try {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return false;
  }
  if (step.accept === "any") return true;
  if (step.accept === "mate") return chess.isCheckmate();
  // A promotion counts whatever piece is chosen when the list has one.
  return step.accept.includes(uci) || (uci.length === 4 && step.accept.some((a) => a.startsWith(uci)));
}
