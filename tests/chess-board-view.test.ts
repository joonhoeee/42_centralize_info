import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Board, GLYPHS, toggleMark } from "@/components/chess/Board";
import { ChessHome } from "@/components/chess/ChessHome";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) => createElement("a", { href }, children as never),
}));

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const draw = (orientation: "w" | "b", fen = START) =>
  renderToStaticMarkup(createElement(Board, { fen, orientation, movable: true, lastMove: null, onMove: () => {} }));

test("the start position: 64 square buttons, 32 pieces", () => {
  const out = draw("w");
  expect(out.match(/<button[^>]*class="csq/g)).toHaveLength(64);
  expect(out.match(/class="piece/g)).toHaveLength(32);
  expect(out).toContain('aria-label="e2, white pawn"');
  expect(out).toContain('aria-label="e4"');
});

test("White sees a8 first; Black sees h1 first", () => {
  const first = (out: string) => /aria-label="([a-h][1-8])/.exec(out)![1];
  expect(first(draw("w"))).toBe("a8");
  expect(first(draw("b"))).toBe("h1");
});

test("the king in check is marked", () => {
  const out = draw("w", "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3");
  expect(out).toMatch(/class="csq [a-z]+ check"[^>]*aria-label="e1, white king"/);
});

test("pieces are text symbols that phones will not turn into emoji", () => {
  expect(Object.keys(GLYPHS)).toHaveLength(12);
  for (const g of Object.values(GLYPHS)) expect(g.endsWith("︎")).toBe(true);
  expect(GLYPHS.wK).toBe("♔︎");
  expect(GLYPHS.bP).toBe("♟︎");
});

test("the chess page opens on a choice: play, review, puzzles, learn or train", () => {
  const out = renderToStaticMarkup(createElement(ChessHome, { login: "alice" }));
  expect(out.match(/<button/g)).toHaveLength(7);
  for (const tile of ["Puzzles", "Learn", "Train"]) expect(out).toContain(`<b>${tile}</b>`);
  expect(out).toContain("Your game history");
  expect(out).toContain("<b>vs Computer</b>");
  expect(out).toContain("<b>vs Players</b>");
  expect(out).toContain("<b>Review a game</b>");
  expect(out).toContain('href="https://github.com/official-stockfish/Stockfish"');
});

test("right-click marks toggle: a drag adds or removes an arrow, a click rings or un-rings a square", () => {
  const none = { arrows: [], squares: [] };
  const a = toggleMark(none, "e2", "e4");
  expect(a).toEqual({ arrows: [{ from: "e2", to: "e4" }], squares: [] });
  expect(toggleMark(a, "e2", "e4")).toEqual(none);
  const b = toggleMark(a, "d5", "d5");
  expect(b.squares).toEqual(["d5"]);
  expect(toggleMark(b, "d5", "d5").squares).toEqual([]);
});
