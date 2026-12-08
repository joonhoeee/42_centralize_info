import { readFileSync } from "node:fs";
import { boardFromQuery, BOARDS } from "@/lib/games/boards";

test("the tabs: the three pasted games, then 42 Stack", () => {
  expect(BOARDS.map((b) => b.id)).toEqual(["wordle", "krillion", "contexto", "stack"]);
});

test("?game= opens that tab; anything else opens the default", () => {
  expect(boardFromQuery("stack")).toBe("stack");
  expect(boardFromQuery("krillion")).toBe("krillion");
  for (const other of [undefined, "", "chess", ["stack"], 3]) expect(boardFromQuery(other)).toBeUndefined();
});

// A server page that reads a value from a "use client" file gets a placeholder, not the value, and only
// fails once deployed (this crashed /leaderboard). Server pages may take components from such files, nothing else.
test("no server page uses a plain value exported from a client component", () => {
  for (const page of ["src/app/leaderboard/page.tsx", "src/app/stack/page.tsx", "src/app/map/page.tsx", "src/app/page.tsx"]) {
    const source = readFileSync(page, "utf8");
    for (const [, names, from] of source.matchAll(/import \{([^}]+)\} from "@\/components\/([^"]+)"/g)) {
      if (!readFileSync(`src/components/${from}.tsx`, "utf8").startsWith('"use client"')) continue;
      for (const name of names.split(",").map((n) => n.trim())) expect(name, `${page} imports ${name} from a client file`).toMatch(/^[A-Z][a-z]/);
    }
  }
});
