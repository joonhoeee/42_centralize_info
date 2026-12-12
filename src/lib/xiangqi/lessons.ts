// Learn for Chinese chess: short interactive lessons, the same shape as the chess ones. Every position and answer
// here is checked by tests/xiangqi-lessons.test.ts. Boards: files a–i left to right from Red's side, ranks 1–10
// from Red's back rank; FEN lists rank 10 first.
import { Game, START_FEN } from "./rules";

export type XqLessonStep =
  | { kind: "read"; text: string; fen?: string; arrows?: [string, string][]; highlight?: string[] }
  | {
      kind: "move";
      text: string;
      fen: string;
      /** Moves accepted (UCI); "mate" for any checkmate; "win" for any move that leaves the other side no move at all; "any". */
      accept: string[] | "mate" | "win" | "any";
      /** After the first accepted move: the opponent's reply, your next move, and so on (single-answer steps only). */
      line?: string[];
      done: string;
    };

export type XqLesson = { id: string; title: string; blurb: string; steps: XqLessonStep[] };

/** The position after these moves from the start. */
const after = (...moves: string[]) => new Game(START_FEN, moves).fen();

export const XQ_LESSONS: XqLesson[] = [
  {
    id: "board",
    title: "The board and the pieces",
    blurb: "Points, the river, the palaces, and how each piece moves.",
    steps: [
      {
        kind: "read",
        fen: START_FEN,
        text: "Pieces stand on the points where lines cross: 9 files by 10 ranks. The river (楚河 漢界) splits the board in two, and each side has a palace: the 3×3 box with the cross. Red moves first. Each side has a general, two advisors, two elephants, two horses, two chariots, two cannons and five soldiers.",
        highlight: ["d1", "e1", "f1", "d2", "e2", "f2", "d3", "e3", "f3"],
      },
      { kind: "move", text: "The chariot (車) moves any number of points in a straight line, like a rook in chess. It's the strongest piece. Capture the soldier with your chariot.", fen: "4k4/9/9/9/p8/9/9/9/9/R2K5 w - - 0 1", accept: ["a1a6"], done: "Straight up the file. Get your chariots out early: they dominate open files." },
      { kind: "move", text: "The horse (馬) moves one point straight, then one diagonally outward, like a chess knight. Capture the soldier with your horse.", fen: "4k4/9/9/9/9/3p5/9/2N6/9/3K5 w - - 0 1", accept: ["c3d5"], done: "Unlike a chess knight, a horse can be blocked. That's next." },
      {
        kind: "move",
        text: "A horse can't jump if the point it first steps onto (its \"leg\") is occupied. Your soldier on c4 blocks the jump to d5. Capture the soldier the horse can still reach.",
        fen: "4k4/9/9/9/9/3p5/2P6/2N6/4p4/3K5 w - - 0 1",
        accept: ["c3e2"],
        done: "The leg towards e2 is d3, which is empty. Blocking a horse's leg is a common way to defend.",
      },
      { kind: "move", text: "The cannon (炮) moves like a chariot, but to capture it must jump over exactly one piece, called the screen. Use the soldier on b6 as a screen and capture the horse.", fen: "4k4/9/1n7/9/1p7/9/9/1C7/9/3K5 w - - 0 1", accept: ["b3b8"], done: "Cannons need a screen to attack, so they get stronger when the board is full." },
      { kind: "move", text: "Soldiers (兵) move one point forward. Once across the river they may also step sideways, but never back. Capture the horse beside your soldier.", fen: "4k4/9/9/9/3nP4/9/9/9/9/3K5 w - - 0 1", accept: ["e6d6"], done: "A soldier across the river is worth about twice as much as one at home." },
      { kind: "move", text: "The elephant (相) moves exactly two points diagonally and can never cross the river. It's blocked if the point in between (its \"eye\") is occupied. Capture the soldier with your elephant.", fen: "4k4/9/9/9/9/9/9/4p4/9/2BK5 w - - 0 1", accept: ["c1e3"], done: "Elephants are defenders: they guard the points around your palace." },
      { kind: "move", text: "The advisor (仕) moves one point diagonally and must stay inside the palace. Capture the soldier with your advisor.", fen: "4k4/9/9/9/9/9/9/9/4p4/3A1K3 w - - 0 1", accept: ["d1e2"], done: "Advisors only ever stand on five points: the corners and the centre of the palace." },
      { kind: "move", text: "The general (帥) moves one point straight (not diagonally) and must stay inside the palace. Your general is in check from the soldier. Capture it.", fen: "5k3/9/9/9/9/9/9/9/3p5/3K5 w - - 0 1", accept: ["d1d2"], done: "Win the game by checkmating the enemy general, just like the king in chess." },
    ],
  },
  {
    id: "rules",
    title: "Special rules",
    blurb: "Facing generals, no moves left loses, and repetition.",
    steps: [
      {
        kind: "read",
        fen: "4k4/9/9/9/9/9/9/9/9/5K3 w - - 0 1",
        text: "The two generals may never face each other on the same file with nothing in between. Here the black general can't step onto the f-file while your general holds it: your general acts like a chariot along its file.",
        highlight: ["f10", "f9", "f8"],
      },
      {
        kind: "move",
        text: "Use that rule. Your soldier on e8 guards e9, and your general on f1 keeps the black general off the f-file. Checkmate with the chariot.",
        fen: "4k4/9/4P4/9/9/9/9/9/9/R4K3 w - - 0 1",
        accept: "mate",
        done: "The general can't go to d10 (the chariot), e9 (the soldier) or f10 (facing your general). Checkmate!",
      },
      {
        kind: "move",
        text: "Unlike chess, stalemate isn't a draw: if the other side has no legal move, you win. Black has only a general on f10. Move your soldier so it has no move at all — without giving check.",
        fen: "5k3/9/4P4/9/9/9/9/9/9/4K4 w - - 0 1",
        accept: "win",
        done: "From e9 the soldier guards e10 and f9, and the general has nowhere to go. In chess that would be a draw; here you win.",
      },
      {
        kind: "read",
        text: "Repeating moves: if the same position comes up three times, the game is drawn — unless one side gave check with every move, then that side loses. Perpetual check is not allowed in xiangqi; you must find another way.",
      },
    ],
  },
  {
    id: "mates",
    title: "Checkmate patterns",
    blurb: "Double cannon, horse behind cannon, and chariot mates.",
    steps: [
      {
        kind: "move",
        text: "Double cannon (重炮): one cannon screens for the other on the same file. Move your second cannon onto the e-file behind the first and checkmate.",
        fen: "3aka3/9/9/9/4C4/9/9/1C7/9/3K5 w - - 0 1",
        accept: ["b3e3"],
        done: "The general can't escape to e9 (still on the line), and an advisor stepping in just becomes a screen for the front cannon.",
      },
      {
        kind: "move",
        text: "Horse behind cannon (馬後炮): the horse on e8 guards d10 and f10 and is a screen for your cannon. Checkmate.",
        fen: "4k4/9/4N4/9/9/9/9/1C7/9/3K5 w - - 0 1",
        accept: ["b3e3"],
        done: "One of the most famous mates in xiangqi. Watch for an enemy horse near your palace.",
      },
      {
        kind: "move",
        text: "Two chariots are deadly. Checkmate the general in its palace.",
        fen: "3k5/9/9/9/9/9/9/9/R8/1R2K4 w - - 0 1",
        accept: "mate",
        done: "One chariot cuts off a rank, the other delivers mate. 二鬼拍門 — or simply, two chariots win.",
      },
    ],
  },
  {
    id: "openings",
    title: "Opening ideas",
    blurb: "The central cannon, the screen horses, and getting chariots out.",
    steps: [
      {
        kind: "move",
        text: "The most popular first move is the central cannon (中炮), written C2.5: the cannon on your second file from the right moves to the centre, aiming at Black's central soldier. Play it.",
        fen: START_FEN,
        accept: ["h3e3"],
        line: ["h10g8", "h1g3"],
        done: "C2.5, Black answers H8+7 to guard the central soldier, and you develop your horse with H2+3 so the cannon is protected.",
      },
      {
        kind: "read",
        fen: after("h3e3", "h10g8", "h1g3", "b10c8"),
        text: "Black brings out the other horse too: the screen horses (屏風馬), Black's classic defence against the central cannon. Both horses guard the central soldier, so the cannon can't simply take it.",
        highlight: ["c8", "g8", "e7"],
      },
      {
        kind: "move",
        text: "Now get your chariot out: move it one point left, to the file the horse just left (R1.2).",
        fen: after("h3e3", "h10g8", "h1g3", "b10c8"),
        accept: ["i1h1"],
        done: "R1.2. Chariots are slow to start in the corners, so open them early — the h-file is now free for yours.",
      },
      {
        kind: "move",
        text: "The pawn opening (仙人指路) is a quieter start: push the soldier on your third file (P3+1 or P7+1) to free a horse and see what Black does. Play either one.",
        fen: START_FEN,
        accept: ["c4c5", "g4g5"],
        done: "A flexible start: you can still choose the central cannon later.",
      },
    ],
  },
];

/** Whether `uci` answers a move step. */
export function acceptsXqMove(step: Extract<XqLessonStep, { kind: "move" }>, uci: string): boolean {
  const game = new Game(step.fen);
  const mover = game.turn;
  try {
    game.play(uci);
  } catch {
    return false;
  }
  if (step.accept === "any") return true;
  const end = game.end();
  if (step.accept === "mate") return end?.reason === "checkmate";
  if (step.accept === "win") return Boolean(end && end.winner === mover && (end.reason === "checkmate" || end.reason === "stalemate"));
  return step.accept.includes(uci);
}
