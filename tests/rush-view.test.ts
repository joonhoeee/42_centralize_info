import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QuickLinks } from "@/components/QuickLinks";
import { RushGame } from "@/components/RushGame";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) => createElement("a", { href }, children as never),
}));

test("before a run: the passage letter by letter, the 30-second clock, the length choices, and a way to the weekly board", () => {
  const out = renderToStaticMarkup(createElement(RushGame));
  expect(out).toContain("Moulinette Rush");
  expect(out).toContain('data-state="pending"');
  expect(out).not.toMatch(/data-state="(correct|incorrect|extra|missed)"/);
  expect(out).toMatch(/<dt>Time<\/dt><dd>30<\/dd>/);
  expect(out).toMatch(/<dt>WPM<\/dt><dd>0<\/dd>/);
  for (const s of [15, 30, 60]) expect(out).toContain(`>${s}s</button>`);
  expect(out).toContain('aria-pressed="true">30s</button>');
  expect(out).toContain(">Restart</button>");
  expect(out).toContain('<a href="/leaderboard#rush">');
  expect(out).not.toContain("rush-result");
});

test("a visually hidden text field for phone keyboards, empty, with the phone's autocorrect and capitals off", () => {
  const out = renderToStaticMarkup(createElement(RushGame));
  const field = out.match(/<input [^>]*>/)?.[0] ?? "";
  for (const attr of ['class="sr-only"', 'type="text"', 'aria-label="Type the passage"', 'autoComplete="off"', 'autoCorrect="off"', 'autoCapitalize="none"', 'spellCheck="false"', 'value=""'])
    expect(field.toLowerCase()).toContain(attr.toLowerCase());
});

test("the default 30-second run says it is ranked", () => {
  const out = renderToStaticMarkup(createElement(RushGame));
  expect(out).toContain('<p class="rush-ranked" data-ranked="true">Ranked: counts for this week&#x27;s leaderboard.</p>');
});

test("the dashboard's quick links lead to it", () => {
  expect(renderToStaticMarkup(createElement(QuickLinks))).toContain('<a href="/rush"><span>Moulinette Rush</span></a>');
});
