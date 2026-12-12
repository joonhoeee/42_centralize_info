import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LeaderboardView } from "@/components/LeaderboardView";
import { BOARDS } from "@/lib/games/boards";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) => createElement("a", { href }, children as never),
}));

test("the boards: the three pasted games, then the dashboard's own", () => {
  expect(BOARDS.map((b) => b.id)).toEqual(["wordle", "krillion", "contexto", "connections", "poopdle", "stack", "run", "rush", "chess", "xiangqi"]);
});

test("every game has a card of its own on the page, all at once, with no tabs", () => {
  const out = renderToStaticMarkup(createElement(LeaderboardView));
  const cards = [...out.matchAll(/<section class="card board-card" id="(\w+)"><h2[^>]*>(?:<a [^>]*>)?([^<]+)/g)].map((m) => `${m[1]}:${m[2]}`);
  expect(cards).toEqual(["wordle:Wordle", "krillion:Krillion", "contexto:Contexto", "connections:Connections", "poopdle:Poopdle", "stack:42 Stack", "run:Black Hole Run", "rush:Moulinette Rush", "chess:Chess", "xiangqi:Chinese Chess"]);
  expect(out).not.toContain('role="tab"');
  expect(out).toContain('<a href="/stack">Play 42 Stack →</a>');
  expect(out).toContain('<a href="/run">Play Black Hole Run →</a>');
  expect(out).toContain('<a href="/rush">Play Moulinette Rush →</a>');
});

// A server page that reads a value from a "use client" file gets a placeholder, not the value, and only
// fails once deployed (this crashed /leaderboard). Server pages may take components from such files, nothing else.
test("no server page uses a plain value exported from a client component", () => {
  for (const page of ["src/app/leaderboard/page.tsx", "src/app/stack/page.tsx", "src/app/run/page.tsx", "src/app/rush/page.tsx", "src/app/map/page.tsx", "src/app/page.tsx"]) {
    const source = readFileSync(page, "utf8");
    for (const [, names, from] of source.matchAll(/import \{([^}]+)\} from "@\/components\/([^"]+)"/g)) {
      if (!readFileSync(`src/components/${from}.tsx`, "utf8").startsWith('"use client"')) continue;
      for (const name of names.split(",").map((n) => n.trim())) expect(name, `${page} imports ${name} from a client file`).toMatch(/^[A-Z][a-z]/);
    }
  }
});
