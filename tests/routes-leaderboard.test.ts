import type { ScoreRow } from "@/lib/games/parse";
import type { ScoreStore } from "@/lib/games/store";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("@/lib/ft/sources", () => ({ loadPhotos: async () => new Map([["bob", "/p/bob"]]) }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/games/store", () => ({ scoreStore: () => db.store }));

import { GET, POST } from "@/app/api/leaderboard/route";

function memoryStore(): ScoreStore & { rows: ScoreRow[] } {
  const rows: ScoreRow[] = [];
  return {
    rows,
    board: async (game, puzzle) => rows.filter((r) => r.game === game && r.puzzle === puzzle),
    add: async (row) => {
      if (rows.some((r) => r.game === row.game && r.puzzle === row.puzzle && r.login === row.login)) return "exists";
      rows.push(row);
      return "added";
    },
    anchor: async (game) => {
      const first = rows.filter((r) => r.game === game).sort((a, b) => a.postedAt - b.postedAt)[0];
      return first ? { puzzle: first.puzzle, postedAt: first.postedAt } : null;
    },
    latest: async (game) => rows.filter((r) => r.game === game).reduce<number | null>((m, r) => Math.max(m ?? 0, r.puzzle), null),
  };
}

const NOW = Date.UTC(2024, 2, 15, 4); // Wordle #1000
const get = (query: string) => GET(new Request("http://localhost/api/leaderboard?" + query));
const post = (body: unknown) => POST(new Request("http://localhost/api/leaderboard", { method: "POST", body: JSON.stringify(body) }));
let store: ReturnType<typeof memoryStore>;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  session.value = { userId: 101, login: "alice" };
  db.store = store = memoryStore();
});
afterEach(() => vi.useRealTimers());

test("signed out: 401 and nothing is read or stored", async () => {
  session.value = null;
  expect((await get("game=wordle")).status).toBe(401);
  expect((await post({ text: "Wordle 1,000 3/6" })).status).toBe(401);
  expect(store.rows).toEqual([]);
});

test("a posted score goes on today's board under the session's login, whatever the body claims", async () => {
  const res = await post({ text: "Wordle 1,000 3/6", login: "mallory" });
  expect(res.status).toBe(201);
  expect(await res.json()).toEqual({ game: "wordle", puzzle: 1000 });
  expect(await (await get("game=wordle")).json()).toEqual({
    game: "wordle",
    puzzle: 1000,
    today: 1000,
    title: "Puzzle #1000",
    entries: [{ rank: 1, login: "alice", photo: null, label: "3/6", hard: false, mine: true }],
  });
});

test("the board is ranked and marks only the reader's own row", async () => {
  await post({ text: "Wordle 1,000 4/6" });
  session.value = { userId: 102, login: "bob" };
  await post({ text: "Wordle 1,000 2/6*" });
  const board = await (await get("game=wordle&puzzle=1000")).json();
  expect(board.entries).toEqual([
    { rank: 1, login: "bob", photo: "/p/bob", label: "2/6", hard: true, mine: true },
    { rank: 2, login: "alice", photo: null, label: "4/6", hard: false, mine: false },
  ]);
});

test("text that is not a share text: 400 with the reason, nothing stored", async () => {
  const res = await post({ text: "I got it in 2 today!" });
  expect(res.status).toBe(400);
  expect((await res.json()).error).toMatchObject({ kind: "refused", message: expect.stringMatching(/share text/) });
  expect((await post({})).status).toBe(400);
  expect((await post("nonsense")).status).toBe(400);
  expect(store.rows).toEqual([]);
});

test("an old puzzle is refused; yesterday's and tomorrow's numbers are allowed for time zones", async () => {
  const old = await post({ text: "Wordle 990 1/6" });
  expect(old.status).toBe(400);
  expect((await old.json()).error.message).toBe("That is puzzle #990, and today's is #1000. Only today's puzzle can be posted.");
  expect((await post({ text: "Wordle 999 3/6" })).status).toBe(201);
  expect((await post({ text: "Wordle 1,001 3/6" })).status).toBe(201);
});

test("posting twice: the second is refused and the first stands", async () => {
  await post({ text: "Wordle 1,000 5/6" });
  const again = await post({ text: "Wordle 1,000 1/6" });
  expect(again.status).toBe(409);
  expect((await again.json()).error.message).toBe("You have already posted a score for puzzle #1000.");
  expect(store.rows.map((r) => r.value)).toEqual([5]);
});

test("Krillion has no known calendar: the first post sets it, and later posts are held to it", async () => {
  expect(await (await get("game=krillion")).json()).toEqual({ game: "krillion", puzzle: null, today: null, title: null, entries: [] });
  expect((await post({ text: "Krillion #57 🦐 8421  🟦" })).status).toBe(201);
  session.value = { userId: 102, login: "bob" };
  expect((await post({ text: "Krillion #12 🦐 9999  🟦" })).status).toBe(400);
  vi.setSystemTime(NOW + 2 * 86_400_000);
  expect((await post({ text: "Krillion #59 🦐 100  🟦" })).status).toBe(201);
  expect((await (await get("game=krillion")).json()).puzzle).toBe(59);
});

test("an unknown game is refused", async () => {
  expect((await get("game=checkers")).status).toBe(400);
});

test("no database, or a database that fails: 503 with the leaderboard's own words", async () => {
  const words = { error: { kind: "upstream", message: "The leaderboard is unavailable right now." } };
  db.store = null;
  for (const res of [await get("game=wordle"), await post({ text: "Wordle 1,000 3/6" })]) {
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual(words);
  }
  db.store = { ...memoryStore(), anchor: async () => Promise.reject(new Error("db down")) };
  vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await get("game=krillion");
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual(words);
  vi.restoreAllMocks();
});
