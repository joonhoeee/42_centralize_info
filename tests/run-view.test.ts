import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RunGame, tileClasses } from "@/components/RunGame";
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
  expect(tileClasses({ ...g, power: 5 }).filter((c) => c === "mz mz-hole mz-weak")).toHaveLength(3);
  expect(tileClasses({ ...g, over: true })).not.toContain("mz mz-me");
});

test("before a game: the maze, a Start button, the arrows, and a way to the weekly board", () => {
  const out = renderToStaticMarkup(createElement(RunGame));
  expect(out).toContain(">Start</button>");
  expect(out).toContain('<a href="/leaderboard#run">');
  for (const name of ["Up", "Left", "Down", "Right"]) expect(out).toContain(`aria-label="${name}" disabled=""`);
  expect(out.match(/class="mz mz-wall"/g)!.length).toBeGreaterThan(100);
});
