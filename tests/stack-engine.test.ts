import { fallMs, hardDrop, HEIGHT, move, newGame, rotate, SHAPES, SHAPE_COUNT, softDrop, tick, view, WIDTH, type Game } from "@/lib/stack/engine";

const BAR = 3;
const SQUARE = 2;
const squares = (cells: number[][]) => cells.flat().filter(Boolean).length;
/** A game with a chosen shape falling and a chosen board. */
function setup(id: number, board?: number[][], next = SQUARE): Game {
  const g = newGame(1);
  const shape = SHAPES[id];
  return { ...g, board: board ?? g.board, shape, id, x: Math.floor((WIDTH - shape[0].length) / 2), y: 0, next };
}
const emptyBoard = () => Array.from({ length: HEIGHT }, () => Array<number>(WIDTH).fill(0));

test("ten shapes of 3, 4 and 5 squares", () => {
  expect(SHAPE_COUNT).toBe(10);
  expect(SHAPES.map(squares).sort()).toEqual([3, 3, 4, 4, 4, 4, 4, 4, 4, 5]);
});

test("a new game: empty well, a shape at the top, level 1, nothing scored", () => {
  const g = newGame(7);
  expect(g.board).toHaveLength(HEIGHT);
  expect(g.board.every((r) => r.length === WIDTH && r.every((c) => c === 0))).toBe(true);
  expect(g).toMatchObject({ y: 0, score: 0, rows: 0, level: 1, placed: 0, over: false });
  expect(squares(view(g))).toBe(squares(SHAPES[g.id]));
});

test("the same seed deals the same shapes, and every ten are all different", () => {
  const deal = (seed: number) => {
    const ids: number[] = [];
    let g = newGame(seed);
    for (let i = 0; i < 10; i++) {
      ids.push(g.id);
      g = { ...hardDrop(g), board: emptyBoard(), over: false };
    }
    return ids;
  };
  expect(deal(42)).toEqual(deal(42));
  expect(deal(42)).not.toEqual(deal(43));
  expect([...deal(42)].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("moving stops at the walls", () => {
  let g = setup(SQUARE);
  for (let i = 0; i < 20; i++) g = move(g, -1);
  expect(g.x).toBe(0);
  for (let i = 0; i < 20; i++) g = move(g, 1);
  expect(g.x).toBe(WIDTH - 2);
});

test("turning the bar stands it up; four turns bring it back", () => {
  const g = setup(BAR);
  const up = rotate(g);
  expect(up.shape).toEqual([[1], [1], [1], [1]]);
  expect(rotate(rotate(rotate(up))).shape).toEqual(g.shape);
});

test("turning against the right wall shifts the shape in; it never leaves the well", () => {
  let g = rotate(setup(BAR)); // standing
  for (let i = 0; i < 20; i++) g = move(g, 1);
  expect(g.x).toBe(WIDTH - 1);
  const flat = rotate(g);
  expect(flat.shape).toEqual([[1, 1, 1, 1]]);
  expect(flat.x).toBeLessThanOrEqual(WIDTH - 4);
  expect(squares(view(flat))).toBe(4);
});

test("a shape with no room to turn stays as it is", () => {
  const board = emptyBoard();
  for (let r = 0; r < HEIGHT; r++) for (let c = 0; c < WIDTH; c++) if (c !== 4) board[r][c] = 1;
  const g = { ...rotate(setup(BAR)), board, x: 4, y: 0 }; // standing bar in a one-wide shaft
  expect(rotate(g)).toBe(g);
});

test("the clock moves a shape down one row, and lands it at the bottom", () => {
  let g = setup(SQUARE);
  g = tick(g);
  expect(g.y).toBe(1);
  for (let i = 0; i < HEIGHT; i++) if (g.placed === 0) g = tick(g);
  expect(g.placed).toBe(1);
  expect(g.board[HEIGHT - 1].filter(Boolean)).toHaveLength(2);
  expect(g.board[HEIGHT - 2].filter(Boolean)).toHaveLength(2);
  expect(g.score).toBe(0);
});

test("soft drop is a point a row; hard drop two a row and lands at once", () => {
  expect(softDrop(setup(SQUARE))).toMatchObject({ y: 1, score: 1 });
  const dropped = hardDrop(setup(SQUARE));
  expect(dropped).toMatchObject({ placed: 1, score: 2 * (HEIGHT - 2), id: SQUARE });
});

test("a full row disappears, what is above falls, and it scores 100 × level", () => {
  const board = emptyBoard();
  board[HEIGHT - 1] = [1, 1, 1, 0, 0, 0, 0, 1, 1, 1];
  board[HEIGHT - 2][0] = 5;
  const g = hardDrop({ ...setup(BAR, board), level: 3 });
  expect(g.rows).toBe(1);
  expect(g.score).toBe(100 * 3 + 2 * (HEIGHT - 1));
  expect(g.board[HEIGHT - 1]).toEqual([5, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});

test("four rows at once score 800, and the tenth row raises the level", () => {
  const board = emptyBoard();
  for (let r = HEIGHT - 4; r < HEIGHT; r++) board[r] = [1, 1, 1, 1, 0, 1, 1, 1, 1, 1];
  const standing = { ...rotate(setup(BAR, board)), x: 4, y: 0, rows: 6 };
  const g = hardDrop(standing);
  expect(g.rows).toBe(10);
  expect(g.level).toBe(2);
  expect(g.score).toBe(800 + 2 * (HEIGHT - 4));
  expect(g.board.flat().every((c) => c === 0)).toBe(true);
});

test("when the next shape cannot enter, the game is over and nothing changes it any more", () => {
  const board = emptyBoard();
  for (let r = 1; r < HEIGHT; r++) board[r] = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0];
  const g = hardDrop(setup(SQUARE, board));
  expect(g.over).toBe(true);
  for (const act of [tick, softDrop, hardDrop, rotate, (x: Game) => move(x, 1)]) expect(act(g)).toBe(g);
});

test("it falls faster each level, down to 80 ms", () => {
  expect(fallMs(1)).toBe(800);
  expect(fallMs(2)).toBe(740);
  expect(fallMs(50)).toBe(80);
});
