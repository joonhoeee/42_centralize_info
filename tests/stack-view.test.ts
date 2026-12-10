import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Squares, StackGame } from "@/components/StackGame";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) => createElement("a", { href }, children as never),
}));

test("squares are coloured by the shape they came from; empty ones are plain", () => {
  const out = renderToStaticMarkup(createElement(Squares, { cells: [[0, 3], [3, 3]], className: "next" }));
  expect(out.match(/class="sq sq3"/g)).toHaveLength(3);
  expect(out.match(/class="sq"/g)).toHaveLength(1);
  expect(out).toContain("grid-template-columns:repeat(2, 1fr)");
});

test("before a game: an empty 10 × 20 well, a Start button, the keys, and a way to the weekly board", () => {
  const out = renderToStaticMarkup(createElement(StackGame));
  expect(out.match(/class="sq"/g)).toHaveLength(200);
  expect(out).toContain(">Start</button>");
  expect(out).toContain('<a href="/leaderboard#stack">');
  for (const name of ["Move left", "Turn", "Move right", "Down", "Drop"]) expect(out).toContain(`aria-label="${name}" disabled=""`);
});

test("the drop outline marks where the falling shape will land, and only empty squares", async () => {
  const { newGame, viewWithGhost, hardDrop } = await import("@/lib/stack/engine");
  const g = newGame(3);
  const cells = viewWithGhost(g);
  const ghost = cells.flat().filter((c) => c < 0);
  expect(ghost.length).toBe(g.shape.flat().filter(Boolean).length);
  expect(ghost.every((c) => c === -(g.id + 1))).toBe(true);
  // It sits on the floor, where a hard drop would put the shape.
  const landed = hardDrop(g).board;
  cells.forEach((row, y) => row.forEach((c, x) => c < 0 && expect(landed[y][x]).toBe(g.id + 1)));
  const out = renderToStaticMarkup(createElement(Squares, { cells: [[-3, 0]], className: "well" }));
  expect(out).toContain('class="sq ghost sq3"');
});
