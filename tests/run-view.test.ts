import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { COFFEE_ENDING, RunGame, tileClasses } from "@/components/RunGame";
import { COLS, DOTS, COFFEES, newRun, ROWS } from "@/lib/run/engine";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) => createElement("a", { href }, children as never),
}));

test("the maze is drawn tile by tile: walls, dots, coffees, three black holes and the student on top", () => {
  const g = newRun(1);
  const cells = tileClasses(g);
  expect(cells).toHaveLength(COLS * ROWS);
  const count = (name: string) => cells.filter((c) => c === name).length;
  expect(count("mz mz-dot")).toBe(DOTS);
  expect(count("mz mz-coffee")).toBe(COFFEES);
  expect(count("mz mz-hole")).toBe(3);
  expect(cells[g.player.y * COLS + g.player.x]).toBe("mz mz-me");
});

test("black holes look different while a coffee lasts, and a finished game shows no student", () => {
  const g = newRun(1);
  expect(tileClasses({ ...g, power: 40 }).filter((c) => c === "mz mz-hole mz-weak")).toHaveLength(3);
  // In the last ticks of a coffee they blink, as a warning.
  expect(tileClasses({ ...g, power: COFFEE_ENDING }).filter((c) => c === "mz mz-hole mz-weak mz-ending")).toHaveLength(3);
  expect(tileClasses({ ...g, over: true })).not.toContain("mz mz-me");
});

test("before a game: the maze, a Start button, the arrows, and a way to the weekly board", () => {
  const out = renderToStaticMarkup(createElement(RunGame));
  expect(out).toContain(">Start</button>");
  expect(out).toContain('<a href="/leaderboard#run">');
  for (const name of ["Up", "Left", "Down", "Right"]) expect(out).toContain(`aria-label="${name}" disabled=""`);
  expect(out.match(/class="mz mz-wall/g)!.length).toBeGreaterThan(100);
});

test("walls round off only their open corners, so neighbouring walls join into one corridor edge", () => {
  const cells = tileClasses(newRun(1));
  // The maze's own top-left corner rounds off; the wall beside it, joined left and right, stays square.
  expect(cells[0]).toBe("mz mz-wall r-tl");
  expect(cells[1]).toBe("mz mz-wall");
  expect(cells.filter((c) => c.startsWith("mz mz-wall r-")).length).toBeGreaterThan(10);
  expect(cells.filter((c) => c.startsWith("mz mz-wall")).every((c) => /^mz mz-wall( r-(tl|tr|bl|br))*$/.test(c))).toBe(true);
});
