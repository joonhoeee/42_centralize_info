// Train for Chinese chess: endgame drills against full-strength Fairy-Stockfish, and opening lines to practise.
// Positions and lines are checked by tests/xiangqi-training.test.ts; each drill was confirmed a forced win with
// the engine.
import type { Side } from "../chess/settings";
import { Game } from "./rules";

export type XqDrill = { id: string; title: string; blurb: string; fen: string; /** Your moves allowed to win in. */ limit: number };

export const XQ_DRILLS: XqDrill[] = [
  { id: "r-k", title: "Chariot against a lone general", blurb: "The easiest win: use your general to hold a file while the chariot closes in.", fen: "9/4k4/9/9/9/9/9/9/9/R2K5 w - - 0 1", limit: 8 },
  { id: "pp-k", title: "Two soldiers", blurb: "March both soldiers across the river and work with your general.", fen: "9/3k5/9/9/9/2P3P2/9/9/9/5K3 w - - 0 1", limit: 20 },
  { id: "np-k", title: "Horse and soldier", blurb: "The horse guards the escape points while the soldier marches in.", fen: "9/4k4/9/9/9/4P4/9/9/1N7/3K5 w - - 0 1", limit: 20 },
  { id: "r-aa", title: "Chariot against two advisors", blurb: "A chariot beats a general with both advisors. Pull the defence apart.", fen: "4k4/4a4/5a3/9/9/9/9/9/9/R4K3 w - - 0 1", limit: 25 },
];

export type XqDrillState = { state: "playing" | "won" | "lost"; reason: string };

/** Where a drill stands after the moves so far (yours and the engine's). */
export function xqDrillState(drill: XqDrill, moves: string[]): XqDrillState {
  const game = new Game(drill.fen, moves);
  const you = new Game(drill.fen).turn;
  const yourMoves = Math.ceil(moves.length / 2);
  const end = game.end();
  if (end) {
    if (end.winner === you) return { state: "won", reason: `${end.reason === "checkmate" ? "Checkmate" : "No moves left for the general — you win"} in ${yourMoves} move${yourMoves === 1 ? "" : "s"}!` };
    if (end.winner === null) return { state: "lost", reason: end.reason === "material" ? "You lost the pieces that could attack. That's a draw." : "The game was drawn." };
    return { state: "lost", reason: end.reason === "perpetual-check" ? "Perpetual check isn't allowed: the side that keeps checking loses." : "You lost this one." };
  }
  if (yourMoves >= drill.limit && game.turn === you) return { state: "lost", reason: `Out of moves: win within ${drill.limit}.` };
  return { state: "playing", reason: "" };
}

/** One move of an opening line (UCI), with why it's played. The trainer shows it in WXF. */
export type XqLineMove = { uci: string; note: string };

export type XqOpeningLine = { id: string; name: string; side: Side; blurb: string; about: string; moves: XqLineMove[] };

export const XQ_OPENING_LINES: XqOpeningLine[] = [
  {
    id: "cannon-screen-horses",
    name: "Central Cannon vs Screen Horses",
    side: "w",
    blurb: "中炮對屏風馬 · Red's main line with a river-crossing chariot",
    about:
      "The central cannon (中炮) is the most popular opening in xiangqi: Red's cannon goes to the centre file and aims at Black's central soldier. Black's most solid answer is the screen horses (屏風馬): both horses out to guard that soldier. Red then brings a chariot out fast and sends it across the river, the sharp \"river-crossing chariot\" (過河車) plan.",
    moves: [
      { uci: "h3e3", note: "Central cannon: aim at the central soldier and the general behind it." },
      { uci: "h10g8", note: "Black guards the central soldier with a horse." },
      { uci: "h1g3", note: "Develop the horse towards the centre, where it guards your central soldier." },
      { uci: "i10h10", note: "Black opens its chariot onto the file the horse left." },
      { uci: "i1h1", note: "Your chariot does the same: chariots belong on open files early." },
      { uci: "b10c8", note: "The second horse: the screen horses are complete." },
      { uci: "c4c5", note: "Push the third soldier to free your left horse's path." },
      { uci: "g7g6", note: "Black does the same on its side." },
      { uci: "h1h7", note: "The river-crossing chariot: it attacks Black's soldiers and ties down the horses." },
    ],
  },
  {
    id: "screen-horses-black",
    name: "Screen Horses (as Black)",
    side: "b",
    blurb: "屏風馬 · Black's solid defence to the central cannon",
    about:
      "As Black against the central cannon, the screen horses are the classical, solid reply. Both horses come out to guard the central soldier, and the chariots follow onto the files the horses left. Black gives Red the centre for now and aims for a sound, flexible position.",
    moves: [
      { uci: "h3e3", note: "Red plays the central cannon." },
      { uci: "h10g8", note: "Guard the central soldier with your horse." },
      { uci: "h1g3", note: "Red develops a horse." },
      { uci: "i10h10", note: "Open your chariot onto the h-file." },
      { uci: "i1h1", note: "Red's chariot comes out too." },
      { uci: "b10c8", note: "The second horse: now both guard the centre — the screen horses." },
    ],
  },
  {
    id: "same-direction",
    name: "Same Direction Cannons",
    side: "b",
    blurb: "順炮 · meet the central cannon with your own",
    about:
      "Instead of defending, Black can answer the central cannon with a central cannon of its own, from the same side (順炮). It's a fighting, double-edged choice: both sides aim at each other's centre and race to develop. Here Black matches Red move for move.",
    moves: [
      { uci: "h3e3", note: "Red plays the central cannon." },
      { uci: "h8e8", note: "Your own central cannon, from the same side: the same direction cannons." },
      { uci: "h1g3", note: "Red develops the horse that protects the centre." },
      { uci: "h10g8", note: "So do you: the horse guards your central soldier." },
      { uci: "i1h1", note: "Red's chariot comes out." },
      { uci: "i10h10", note: "And yours: develop chariots quickly in a fighting opening." },
    ],
  },
  {
    id: "pawn-opening",
    name: "Pawn Opening",
    side: "w",
    blurb: "仙人指路 · a flexible first move",
    about:
      "The pawn opening, \"the immortal points the way\" (仙人指路), pushes the third soldier one point. It opens a path for the horse and keeps Red's options open: you can still play the central cannon later. A common reply is for Black to push its own soldier, the two pawns opening (對兵局).",
    moves: [
      { uci: "c4c5", note: "P7+1: free the path for your left horse." },
      { uci: "g7g6", note: "Black answers in kind: the two pawns opening." },
      { uci: "b1c3", note: "The horse comes out behind the advanced soldier." },
      { uci: "b10c8", note: "Black develops a horse too." },
      { uci: "a1b1", note: "Your chariot steps onto the file the horse left." },
    ],
  },
  {
    id: "elephant-opening",
    name: "Elephant Opening",
    side: "w",
    blurb: "飛相局 · a solid, defensive start",
    about:
      "The elephant opening (飛相局) moves an elephant to the centre point in front of the general first. It's solid rather than sharp: the palace is safe, and Red waits to see Black's plan before choosing where to attack.",
    moves: [
      { uci: "c1e3", note: "E7+5: the elephant guards the centre of your side." },
      { uci: "g7g6", note: "Black pushes a soldier to free its horse." },
      { uci: "h1g3", note: "Develop a horse." },
      { uci: "h10g8", note: "Black develops too." },
      { uci: "i1h1", note: "Bring the chariot onto the open h-file." },
    ],
  },
];

export const xqLineMoves = (line: XqOpeningLine) => line.moves.map((m) => m.uci);
