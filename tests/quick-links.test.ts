import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QuickLinks } from "@/components/QuickLinks";
import { QUICK_LINKS } from "@/lib/links";

test("the list: intra first, then the five games, with the agreed addresses", () => {
  expect(QUICK_LINKS).toEqual([
    { label: "Intra", href: "https://profile.intra.42.fr/", group: "main" },
    { label: "Wordle", href: "https://www.nytimes.com/games/wordle/index.html", group: "games" },
    { label: "Krillion", href: "https://krillion.io/", group: "games" },
    { label: "Contexto", href: "https://contexto.me/en/", group: "games" },
    { label: "Connections", href: "https://www.nytimes.com/games/connections", group: "games" },
    { label: "Poopdle", href: "https://www.poopdle.games/", group: "games" },
  ]);
});

test("every outside link opens in a new tab and cannot reach back into the dashboard", () => {
  const out = renderToStaticMarkup(createElement(QuickLinks));
  for (const l of QUICK_LINKS) expect(out).toContain(`<a href="${l.href}" target="_blank" rel="noopener noreferrer"`);
  expect(out.match(/<a /g)).toHaveLength(QUICK_LINKS.length + 6);
});

test("the leaderboard is part of this site: last, under the games, and opens in the same tab", () => {
  const out = renderToStaticMarkup(createElement(QuickLinks));
  expect(out).toMatch(/<a href="\/stack"><span>42 Stack<\/span>/);
  expect(out).toMatch(/<a href="\/run"><span>Black Hole Run<\/span>/);
  expect(out.indexOf("42 Stack")).toBeLessThan(out.indexOf("Black Hole Run"));
  expect(out).toMatch(/<a href="\/rush"><span>Moulinette Rush<\/span>/);
  expect(out.indexOf("Black Hole Run")).toBeLessThan(out.indexOf("Moulinette Rush"));
  expect(out).toMatch(/<a href="\/chess"><span>Chess<\/span>/);
  expect(out.indexOf("Moulinette Rush")).toBeLessThan(out.indexOf(">Chess<"));
  expect(out).toMatch(/<a href="\/xiangqi"><span>Chinese Chess<\/span>/);
  expect(out.indexOf(">Chess<")).toBeLessThan(out.indexOf("Chinese Chess"));
  expect(out.indexOf("Chinese Chess")).toBeLessThan(out.indexOf("Leaderboard"));
  expect(out).toMatch(/<a href="\/leaderboard"><span>Leaderboard<\/span>/);
  expect(out.indexOf("Contexto")).toBeLessThan(out.indexOf("Leaderboard"));
});

test("a labelled nav, with the Games heading between Intra and Wordle", () => {
  const out = renderToStaticMarkup(createElement(QuickLinks));
  expect(out).toContain('<nav class="links" aria-label="Quick links">');
  expect(out.indexOf("Intra")).toBeLessThan(out.indexOf("Games"));
  expect(out.indexOf("Games")).toBeLessThan(out.indexOf("Wordle"));
  expect(out.indexOf("Wordle")).toBeLessThan(out.indexOf("Krillion"));
  expect(out.indexOf("Krillion")).toBeLessThan(out.indexOf("Contexto"));
  expect(out.indexOf("Contexto")).toBeLessThan(out.indexOf("Connections"));
  expect(out.indexOf("Connections")).toBeLessThan(out.indexOf("Poopdle"));
});
