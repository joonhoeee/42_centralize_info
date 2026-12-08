import { CLEAR_POINTS, COFFEES, coffeeTicks, COLS, DOTS, LIVES, newRun, ROWS, steer, step, tickMs, type Dir, type Run } from "@/lib/run/engine";

const open = (g: Run, x: number, y: number) => g.tiles[y]?.[(x + COLS) % COLS] !== undefined && g.tiles[y][(x + COLS) % COLS] !== "#";
/** Every tile reachable from (x, y), using the tunnel. */
function reachable(g: Run, x: number, y: number): Set<string> {
  const seen = new Set([`${x},${y}`]);
  const queue = [[x, y]];
  for (const [cx, cy] of queue) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = (cx + dx + COLS) % COLS;
      const ny = cy + dy;
      if (open(g, nx, ny) && !seen.has(`${nx},${ny}`)) {
        seen.add(`${nx},${ny}`);
        queue.push([nx, ny]);
      }
    }
  }
  return seen;
}
/** A game with the black holes parked far away and asleep, so only the student matters. */
const alone = (g: Run = newRun(1)): Run => ({ ...g, chasers: g.chasers.map((c) => ({ ...c, wait: 100_000 })) });
const run = (g: Run, ticks: number) => {
  for (let i = 0; i < ticks; i++) g = step(g);
  return g;
};

test("the maze: 19 × 19, walled all round except the tunnel row, four coffees", () => {
  const g = newRun(1);
  expect([COLS, ROWS]).toEqual([19, 19]);
  expect(COFFEES).toBe(4);
  expect(g.tiles.flat().filter((t) => t === ".")).toHaveLength(DOTS);
  expect(g.left).toBe(DOTS + COFFEES);
  const openEdges = g.tiles.flatMap((row, y) => (row[0] !== "#" || row[COLS - 1] !== "#" ? [y] : []));
  expect(openEdges).toEqual([9]);
  expect(g.tiles[0].every((t) => t === "#") && g.tiles[ROWS - 1].every((t) => t === "#")).toBe(true);
});

test("every dot and coffee can be reached from the start, and so can the student from each black hole", () => {
  const g = newRun(1);
  const seen = reachable(g, g.player.x, g.player.y);
  g.tiles.forEach((row, y) => row.forEach((t, x) => (t === "." || t === "o") && expect(seen.has(`${x},${y}`), `${x},${y}`).toBe(true)));
  for (const c of g.chasers) expect(seen.has(`${c.x},${c.y}`)).toBe(true);
});

test("a new game: three lives, round 1, nothing scored, standing still until steered", () => {
  const g = newRun(5);
  expect(g).toMatchObject({ lives: LIVES, round: 1, score: 0, ticks: 0, over: false, power: 0 });
  const after = step(alone(g));
  expect([after.player.x, after.player.y]).toEqual([g.player.x, g.player.y]);
  expect(after.ticks).toBe(1);
});

test("steering moves the student a tile a tick, collecting 10 a dot, and walls stop it", () => {
  let g = steer(alone(), "left");
  const startX = g.player.x;
  g = step(g);
  expect(g.player.x).toBe(startX - 1);
  expect(g.score).toBe(10);
  g = run(g, 30);
  expect(g.player.x).toBe(1); // against the left wall
  expect(g.score).toBe(80); // the eight dots of that corridor, once each
  expect(g.left).toBe(DOTS + COFFEES - 8);
});

test("a turn asked for early is taken at the first opening", () => {
  let g = steer(alone(), "left");
  g = step(g);
  g = steer(g, "up"); // wall above here; the first way up is two tiles further left
  g = run(g, 2);
  expect([g.player.x, g.player.y]).toEqual([6, 11]); // still going left, now under the opening
  g = run(g, 6);
  expect([g.player.x, g.player.y]).toEqual([6, 7]); // turned up at column 6 and stopped under the wall
});

test("the tunnel leads from one side of the maze to the other", () => {
  let g = alone();
  g = { ...g, player: { x: 1, y: 9, dir: null, want: "left" as Dir } };
  g = run(g, 2);
  expect([g.player.x, g.player.y]).toEqual([COLS - 1, 9]);
});

test("meeting a black hole costs a life and sends everyone back to the start; the third ends the game for good", () => {
  let g = newRun(1);
  const meetOnce = (x: Run): Run => step({ ...x, power: 0, chasers: x.chasers.map((c, i) => (i === 0 ? { ...c, x: x.player.x, y: x.player.y } : c)) });
  const home = { x: g.player.x, y: g.player.y };
  g = meetOnce(g);
  expect(g.lives).toBe(2);
  expect(g.over).toBe(false);
  expect({ x: g.player.x, y: g.player.y }).toEqual(home);
  g = meetOnce(meetOnce(g));
  expect(g).toMatchObject({ lives: 0, over: true });
  expect(step(g)).toBe(g);
  expect(steer(g, "up")).toBe(g);
});

test("the student and a black hole walking into each other is a catch: they cannot pass through", () => {
  let g = alone();
  g = { ...g, player: { x: 5, y: 3, dir: null, want: "right" as Dir }, chasers: g.chasers.map((c, i) => (i === 0 ? { x: 6, y: 3, dir: "left" as Dir, wait: 0 } : c)) };
  expect(step(g).lives).toBe(LIVES - 1);
});

test("coffee: 50 points, then black holes are cleared for 200, 400, 800 and sent home", () => {
  let g = alone();
  g = { ...g, player: { x: 2, y: 1, dir: null, want: "left" as Dir } };
  g = step(g); // onto the coffee at (1, 1)
  expect(g.score).toBe(50);
  expect(g.power).toBe(coffeeTicks(1));
  for (const [i, points] of [200, 400, 800].entries()) {
    const before = g.score;
    g = step({ ...g, player: { ...g.player, dir: null, want: null }, chasers: g.chasers.map((c, j) => (j === i ? { ...c, x: g.player.x, y: g.player.y } : c)) });
    expect(g.score - before).toBe(points);
    expect(g.lives).toBe(LIVES);
    expect([g.chasers[i].x, g.chasers[i].y]).not.toEqual([g.player.x, g.player.y]);
  }
  expect(CLEAR_POINTS).toBe(200);
});

test("coffee wears off, and then a black hole catches again", () => {
  let g = { ...alone(), power: 2 };
  g = run(g, 2);
  expect(g.power).toBe(0);
  g = step({ ...g, chasers: g.chasers.map((c, i) => (i === 0 ? { ...c, x: g.player.x, y: g.player.y } : c)) });
  expect(g.lives).toBe(LIVES - 1);
});

test("the hunter closes in on a student who stands still; with coffee it backs away", () => {
  const far = (g: Run) => Math.abs(g.chasers[0].x - g.player.x) + Math.abs(g.chasers[0].y - g.player.y);
  const base = alone();
  const set = (power: number): Run => ({ ...base, power, player: { x: 1, y: 3, dir: null, want: null }, chasers: base.chasers.map((c, i) => (i === 0 ? { x: 9, y: 3, dir: null, wait: 0 } : c)) });
  expect(far(run(set(0), 6))).toBeLessThan(8);
  expect(far(run(set(1000), 6))).toBeGreaterThan(8);
});

test("black holes never stand in a wall, whatever the seed", () => {
  for (const seed of [1, 2, 3]) {
    let g = steer(newRun(seed), "left");
    for (let i = 0; i < 400 && !g.over; i++) {
      g = step(g);
      for (const c of g.chasers) expect(g.tiles[c.y][c.x]).not.toBe("#");
    }
  }
});

test("the same seed plays out the same way", () => {
  const play = (seed: number) => {
    let g = steer(newRun(seed), "right");
    g = run(g, 200);
    return JSON.stringify([g.chasers, g.score, g.lives]);
  };
  expect(play(7)).toBe(play(7));
});

test("emptying the maze starts the next round with everything back, and the score kept", () => {
  let g = alone();
  const tiles = g.tiles.map((row) => row.map((t) => (t === "." || t === "o" ? " " : t)));
  tiles[11][8] = ".";
  g = step(steer({ ...g, tiles, left: 1, score: 990 }, "left"));
  expect(g).toMatchObject({ round: 2, score: 1000, left: DOTS + COFFEES, lives: LIVES });
  expect(g.tiles.flat().filter((t) => t === ".")).toHaveLength(DOTS);
});

test("it gets faster each round and coffee gets shorter, within limits", () => {
  expect([tickMs(1), tickMs(2), tickMs(50)]).toEqual([180, 165, 90]);
  expect([coffeeTicks(1), coffeeTicks(2), coffeeTicks(50)]).toEqual([40, 35, 15]);
});

test("black holes are slower than the student: they move two ticks in three, one in two while a coffee lasts", () => {
  const moves = (power: number) => {
    let g: Run = { ...newRun(1), power, player: { x: 1, y: 17, dir: null, want: null }, chasers: newRun(1).chasers.map((c, i) => (i === 0 ? { x: 9, y: 3, dir: null, wait: 0 } : { ...c, wait: 100_000 })) };
    let count = 0;
    for (let i = 0; i < 12; i++) {
      const before = g.chasers[0];
      g = step(g);
      if (g.chasers[0].x !== before.x || g.chasers[0].y !== before.y) count++;
    }
    return count;
  };
  expect(moves(0)).toBe(8);
  expect(moves(1000)).toBe(6);
});
