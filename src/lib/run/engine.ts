// Black Hole Run: the rules of the game as plain functions, so they can be tested without a browser.
// Everything moves one tile at a time on a clock tick. Each function returns a new game; nothing changes in place.

// The maze. # wall, . XP dot, o coffee, P where the student starts, H where the black holes start,
// space = open floor with nothing on it. The middle row is open at both ends: a tunnel from side to side.
const MAZE = [
  "###################",
  "#o.......#.......o#",
  "#.##.###.#.###.##.#",
  "#.................#",
  "#.##.#.#####.#.##.#",
  "#....#...#...#....#",
  "####.###.#.###.####",
  "#......#.H.#......#",
  "#.####.#.H.#.####.#",
  " ......  H  ...... ",
  "#.####.#####.####.#",
  "#........P........#",
  "#.##.###.#.###.##.#",
  "#o.#.....#.....#.o#",
  "##.#.#.#####.#.#.##",
  "#....#...#...#....#",
  "#.######.#.######.#",
  "#.................#",
  "###################",
];
export const COLS = MAZE[0].length;
export const ROWS = MAZE.length;

function find(mark: string): { x: number; y: number }[] {
  return MAZE.flatMap((row, y) => [...row].flatMap((c, x) => (c === mark ? [{ x, y }] : [])));
}
const START = find("P")[0];
const HOMES = find("H");
export const DOTS = find(".").length;
export const COFFEES = find("o").length;

export const DOT_POINTS = 10;
export const COFFEE_POINTS = 50;
/** Clearing black holes on one coffee: 200, then 400, then 800. */
export const CLEAR_POINTS = 200;
export const LIVES = 3;
const HUNT_RANGE = 8;

export type Dir = "up" | "down" | "left" | "right";
const STEP: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const BACK: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };
const DIRS = Object.keys(STEP) as Dir[];

export type Chaser = { x: number; y: number; dir: Dir | null; /** Ticks it still waits at home before setting off. */ wait: number };
export type Run = {
  /** ROWS × COLS: "#" wall, "." dot, "o" coffee, " " nothing. */
  tiles: string[][];
  player: { x: number; y: number; dir: Dir | null; /** The way the player last asked to go; taken as soon as it is open. */ want: Dir | null };
  chasers: Chaser[];
  /** Ticks of coffee left. While above zero the student clears black holes instead of being caught. */
  power: number;
  /** Black holes cleared on the current coffee. */
  combo: number;
  score: number;
  lives: number;
  round: number;
  ticks: number;
  /** Dots and coffees still in the maze. */
  left: number;
  over: boolean;
  seed: number;
};

/** Milliseconds between ticks. */
export function tickMs(round: number): number {
  return Math.max(90, 180 - 15 * (round - 1));
}
/** How many ticks a coffee lasts. */
export function coffeeTicks(round: number): number {
  return Math.max(15, 40 - 5 * (round - 1));
}

// A small repeatable random number generator (mulberry32), so a seed always plays out the same way.
function random(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) | 0;
  let r = Math.imul(next ^ (next >>> 15), next | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return [((r ^ (r >>> 14)) >>> 0) / 4294967296, next];
}

const freshTiles = () => MAZE.map((row) => [...row].map((c) => (c === "P" || c === "H" ? " " : c)));
const freshChasers = (): Chaser[] => HOMES.map((h, i) => ({ ...h, dir: null, wait: 6 + i * 12 }));
const freshPlayer = () => ({ ...START, dir: null, want: null });

export function newRun(seed: number): Run {
  return {
    tiles: freshTiles(), player: freshPlayer(), chasers: freshChasers(),
    power: 0, combo: 0, score: 0, lives: LIVES, round: 1, ticks: 0, left: DOTS + COFFEES, over: false, seed: seed | 0,
  };
}

/** The tile one step from (x, y), going round through the tunnel at the sides. Null when it is a wall. */
function ahead(tiles: string[][], x: number, y: number, dir: Dir): { x: number; y: number } | null {
  const nx = (x + STEP[dir][0] + COLS) % COLS;
  const ny = y + STEP[dir][1];
  return ny < 0 || ny >= ROWS || tiles[ny][nx] === "#" ? null : { x: nx, y: ny };
}

/** Steps from the student to every tile it can reach. */
function distances(tiles: string[][], from: { x: number; y: number }): number[][] {
  const far = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(Infinity));
  far[from.y][from.x] = 0;
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    for (const dir of DIRS) {
      const to = ahead(tiles, at.x, at.y, dir);
      if (to && far[to.y][to.x] === Infinity) {
        far[to.y][to.x] = far[at.y][at.x] + 1;
        queue.push(to);
      }
    }
  }
  return far;
}

/** The player asks to go a way; the student turns as soon as that way is open. */
export function steer(g: Run, dir: Dir): Run {
  return g.over ? g : { ...g, player: { ...g.player, want: dir } };
}

/** A black hole and the student met. With coffee the black hole is cleared; without, a life is lost. */
function meet(g: Run, index: number): Run {
  if (g.power > 0) {
    const chasers = g.chasers.map((c, i) => (i === index ? { ...HOMES[i], dir: null, wait: 10 } : c));
    return { ...g, chasers, score: g.score + CLEAR_POINTS * 2 ** g.combo, combo: g.combo + 1 };
  }
  const lives = g.lives - 1;
  return { ...g, lives, over: lives === 0, power: 0, combo: 0, player: freshPlayer(), chasers: freshChasers() };
}

function caught(g: Run): number {
  return g.chasers.findIndex((c) => c.x === g.player.x && c.y === g.player.y);
}

/** Where one black hole goes next. */
function chase(g: Run, index: number, far: number[][], seed: number): [Chaser, number] {
  const c = g.chasers[index];
  if (c.wait > 0) return [{ ...c, wait: c.wait - 1 }, seed];
  let ways = DIRS.flatMap((dir) => {
    const to = ahead(g.tiles, c.x, c.y, dir);
    return to ? [{ dir, to }] : [];
  });
  const forward = ways.filter((w) => !c.dir || w.dir !== BACK[c.dir]);
  if (forward.length) ways = forward; // no turning back, except out of a dead end
  const near = (w: (typeof ways)[number]) => far[w.to.y][w.to.x];
  let pick: (typeof ways)[number];
  const fleeing = g.power > 0;
  const hunting = index === 0 || (index === 2 && far[c.y][c.x] <= HUNT_RANGE);
  if (fleeing) pick = ways.reduce((a, b) => (near(b) > near(a) ? b : a));
  else if (hunting) pick = ways.reduce((a, b) => (near(b) < near(a) ? b : a));
  else {
    let r: number;
    [r, seed] = random(seed);
    pick = ways[Math.floor(r * ways.length)];
  }
  return [{ ...c, ...pick.to, dir: pick.dir }, seed];
}

/** One tick of the clock: the student moves and collects, then the black holes move. */
export function step(g: Run): Run {
  if (g.over) return g;
  let next: Run = { ...g, ticks: g.ticks + 1 };

  // The student: turn if the wanted way is open, then go one tile if the way ahead is open.
  const p = next.player;
  const dir = p.want && ahead(next.tiles, p.x, p.y, p.want) ? p.want : p.dir;
  const to = dir ? ahead(next.tiles, p.x, p.y, dir) : null;
  next = { ...next, player: to ? { ...p, ...to, dir } : { ...p, dir: null } };

  const here = next.tiles[next.player.y][next.player.x];
  if (here === "." || here === "o") {
    const tiles = next.tiles.map((row) => [...row]);
    tiles[next.player.y][next.player.x] = " ";
    next = { ...next, tiles, left: next.left - 1, score: next.score + (here === "." ? DOT_POINTS : COFFEE_POINTS) };
    if (here === "o") next = { ...next, power: coffeeTicks(next.round) + 1, combo: 0 };
  }

  // Walking into a black hole counts, so the two can never pass through each other.
  let hit = caught(next);
  if (hit >= 0) next = meet(next, hit);
  if (next.over) return next;
  const lostLife = next.lives < g.lives;

  // The black holes: they move two ticks in three, so the student can outrun them; one in two while running from coffee.
  const theyMove = next.power > 0 ? next.ticks % 2 === 0 : next.ticks % 3 !== 0;
  if (theyMove && !lostLife) {
    const far = distances(next.tiles, next.player);
    for (let i = 0; i < next.chasers.length; i++) {
      const [moved, seed] = chase(next, i, far, next.seed);
      next = { ...next, seed, chasers: next.chasers.map((c, j) => (j === i ? moved : c)) };
      hit = caught(next);
      if (hit >= 0) next = meet(next, hit);
      if (next.over || next.lives < g.lives) return next;
    }
  }

  if (next.power > 0) next = { ...next, power: next.power - 1 };

  // Maze emptied: the next round, a little faster.
  if (next.left === 0) {
    next = { ...next, round: next.round + 1, tiles: freshTiles(), left: DOTS + COFFEES, player: freshPlayer(), chasers: freshChasers(), power: 0, combo: 0 };
  }
  return next;
}
