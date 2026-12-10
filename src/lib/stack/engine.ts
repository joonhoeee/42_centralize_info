// 42 Stack: the rules of the game as plain functions, so they can be tested without a browser.
// Every function takes a game and returns a new one; nothing is changed in place.

export const WIDTH = 10;
export const HEIGHT = 20;

// The ten shapes: 3, 4 and 5 squares. X is a filled square.
const DRAWINGS: string[][] = [
  ["X.", "XX"], // corner
  ["XXX"], // short bar
  ["XX", "XX"], // square
  ["XXXX"], // bar
  [".X.", "XXX"], // tee
  ["X..", "XXX"], // ell
  ["..X", "XXX"], // jay
  [".XX", "XX."], // ess
  ["XX.", ".XX"], // zed
  ["X.X", "XXX"], // u
];
export const SHAPES: number[][][] = DRAWINGS.map((rows) => rows.map((row) => [...row].map((c) => (c === "X" ? 1 : 0))));
export const SHAPE_COUNT = SHAPES.length;

/** Points for clearing 1, 2, 3 or 4 rows with one shape, before the level multiplier. */
export const ROW_POINTS = [0, 100, 300, 500, 800];
export const SOFT_DROP_POINTS = 1;
export const HARD_DROP_POINTS = 2;
export const ROWS_PER_LEVEL = 10;

export type Game = {
  /** HEIGHT rows of WIDTH cells: 0 is empty, otherwise the shape's number + 1 (for its colour). */
  board: number[][];
  /** The falling shape as it is turned now, with its top-left corner at (x, y). */
  shape: number[][];
  id: number;
  x: number;
  y: number;
  /** The shape that comes after this one. */
  next: number;
  score: number;
  rows: number;
  level: number;
  /** How many shapes have landed. */
  placed: number;
  over: boolean;
  seed: number;
  bag: number[];
};

/** Milliseconds a shape waits before falling one row. */
export function fallMs(level: number): number {
  return Math.max(80, 800 - 60 * (level - 1));
}

// A small repeatable random number generator (mulberry32), so a seed always deals the same shapes.
function random(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) | 0;
  let r = Math.imul(next ^ (next >>> 15), next | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return [((r ^ (r >>> 14)) >>> 0) / 4294967296, next];
}

/** Takes the next shape from the bag, refilling it with all ten in a new order when it runs out. */
function deal(bag: number[], seed: number): { id: number; bag: number[]; seed: number } {
  let rest = bag;
  if (!rest.length) {
    rest = SHAPES.map((_, i) => i);
    for (let i = rest.length - 1; i > 0; i--) {
      let r: number;
      [r, seed] = random(seed);
      const j = Math.floor(r * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
  }
  return { id: rest[0], bag: rest.slice(1), seed };
}

function fits(board: number[][], shape: number[][], x: number, y: number): boolean {
  return shape.every((row, r) =>
    row.every((filled, c) => !filled || (x + c >= 0 && x + c < WIDTH && y + r >= 0 && y + r < HEIGHT && board[y + r][x + c] === 0)),
  );
}

function turned(shape: number[][]): number[][] {
  return shape[0].map((_, c) => shape.map((row) => row[c]).reverse());
}

/** Puts shape `id` at the top middle. If it does not fit there, the game is over. */
function enter(g: Game, id: number): Game {
  const shape = SHAPES[id];
  const x = Math.floor((WIDTH - shape[0].length) / 2);
  const drawn = deal(g.bag, g.seed);
  return { ...g, shape, id, x, y: 0, next: drawn.id, bag: drawn.bag, seed: drawn.seed, over: !fits(g.board, shape, x, 0) };
}

export function newGame(seed: number): Game {
  const first = deal([], seed | 0);
  const empty: Game = {
    board: Array.from({ length: HEIGHT }, () => Array<number>(WIDTH).fill(0)),
    shape: [], id: 0, x: 0, y: 0, next: 0, score: 0, rows: 0, level: 1, placed: 0, over: false, seed: first.seed, bag: first.bag,
  };
  return enter(empty, first.id);
}

/** Left (-1) or right (+1), if there is room. */
export function move(g: Game, dx: number): Game {
  return !g.over && fits(g.board, g.shape, g.x + dx, g.y) ? { ...g, x: g.x + dx } : g;
}

/** A quarter turn clockwise. Against a wall or a block it shifts sideways to make room, or does not turn. */
export function rotate(g: Game): Game {
  if (g.over) return g;
  const shape = turned(g.shape);
  for (const dx of [0, -1, 1, -2, 2, -3, 3]) {
    if (fits(g.board, shape, g.x + dx, g.y)) return { ...g, shape, x: g.x + dx };
  }
  return g;
}

/** The shape has landed: fix it in place, clear full rows, score them, and bring in the next shape. */
function land(g: Game): Game {
  const board = g.board.map((row) => [...row]);
  g.shape.forEach((row, r) => row.forEach((filled, c) => filled && (board[g.y + r][g.x + c] = g.id + 1)));
  const kept = board.filter((row) => row.some((cell) => cell === 0));
  const cleared = HEIGHT - kept.length;
  const fresh = Array.from({ length: cleared }, () => Array<number>(WIDTH).fill(0));
  const rows = g.rows + cleared;
  return enter(
    { ...g, board: [...fresh, ...kept], rows, score: g.score + ROW_POINTS[cleared] * g.level, level: 1 + Math.floor(rows / ROWS_PER_LEVEL), placed: g.placed + 1 },
    g.next,
  );
}

/** What the clock does: one row down, or land. */
export function tick(g: Game): Game {
  if (g.over) return g;
  return fits(g.board, g.shape, g.x, g.y + 1) ? { ...g, y: g.y + 1 } : land(g);
}

/** The player pushes it down one row (worth a point), or lands it. */
export function softDrop(g: Game): Game {
  if (g.over) return g;
  return fits(g.board, g.shape, g.x, g.y + 1) ? { ...g, y: g.y + 1, score: g.score + SOFT_DROP_POINTS } : land(g);
}

/** Straight to the bottom and landed at once, worth two points a row. */
export function hardDrop(g: Game): Game {
  if (g.over) return g;
  let y = g.y;
  while (fits(g.board, g.shape, g.x, y + 1)) y++;
  return land({ ...g, y, score: g.score + HARD_DROP_POINTS * (y - g.y) });
}

/** The well as it should be drawn: landed squares plus the falling shape. */
export function view(g: Game): number[][] {
  const cells = g.board.map((row) => [...row]);
  if (!g.over) g.shape.forEach((row, r) => row.forEach((filled, c) => filled && (cells[g.y + r][g.x + c] = g.id + 1)));
  return cells;
}

/** The well with the falling shape's landing place marked as a negative number (minus its colour), for the drop outline. */
export function viewWithGhost(g: Game): number[][] {
  const cells = view(g);
  if (g.over) return cells;
  let y = g.y;
  while (fits(g.board, g.shape, g.x, y + 1)) y++;
  if (y === g.y) return cells;
  g.shape.forEach((row, r) => row.forEach((filled, c) => filled && cells[y + r][g.x + c] === 0 && (cells[y + r][g.x + c] = -(g.id + 1))));
  return cells;
}
