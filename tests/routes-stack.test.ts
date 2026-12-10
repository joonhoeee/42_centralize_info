import type { StackRow, StackStore } from "@/lib/stack/store";
import { weekOf } from "@/lib/stack/rules";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("@/lib/ft/sources", () => ({ loadPhotos: async () => new Map([["bob", "/p/bob"]]) }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/stack/store", () => ({ stackStore: () => db.store }));
vi.mock("@/lib/games/store", () => ({ scoreStore: () => null }));

import { POST } from "@/app/api/stack/score/route";
import { GET } from "@/app/api/leaderboard/route";

function memoryStore(): StackStore & { weeks: Map<number, StackRow[]> } {
  const weeks = new Map<number, StackRow[]>();
  return {
    weeks,
    board: async (week) => [...(weeks.get(week) ?? [])],
    submit: async (week, login, r, at) => {
      const rows = weeks.get(week) ?? weeks.set(week, []).get(week)!;
      const mine = rows.find((x) => x.login === login);
      if (!mine) {
        rows.push({ login, score: r.score, rows: r.rows, plays: 1, at });
        return { best: r.score, improved: true };
      }
      mine.plays++;
      const improved = r.score > mine.score;
      if (improved) Object.assign(mine, { score: r.score, rows: r.rows, at });
      return { best: mine.score, improved };
    },
  };
}

const NOW = Date.UTC(2026, 11, 8, 3); // Tuesday 8 Dec, 11:00 in Malaysia
const WEEK = weekOf(NOW);
const game = (score: number) => ({ score, rows: 5, placed: 40, ms: 60_000 });
const post = (body: unknown) => POST(new Request("http://localhost/api/stack/score", { method: "POST", body: JSON.stringify(body) }));
const board = async (query = "") => (await GET(new Request("http://localhost/api/leaderboard?game=stack" + query))).json();
let store: ReturnType<typeof memoryStore>;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  session.value = { userId: 101, login: "alice" };
  db.store = store = memoryStore();
});
afterEach(() => vi.useRealTimers());

test("signed out: 401, nothing recorded", async () => {
  session.value = null;
  expect((await post(game(500))).status).toBe(401);
  expect((await GET(new Request("http://localhost/api/leaderboard?game=stack"))).status).toBe(401);
  expect(store.weeks.size).toBe(0);
});

test("a finished game is recorded in this week under the session's login, whatever the body claims", async () => {
  const res = await post({ ...game(500), login: "mallory", week: 1 });
  expect(res.status).toBe(201);
  expect(await res.json()).toEqual({ week: WEEK, best: 500, improved: true });
  expect(store.weeks.get(WEEK)).toEqual([{ login: "alice", score: 500, rows: 5, plays: 1, at: NOW }]);
});

test("a worse game later does not replace the best; a better one does; every game is counted", async () => {
  await post(game(900));
  expect(await (await post(game(300))).json()).toEqual({ week: WEEK, best: 900, improved: false });
  expect(await (await post(game(1200))).json()).toEqual({ week: WEEK, best: 1200, improved: true });
  expect(store.weeks.get(WEEK)![0]).toMatchObject({ score: 1200, plays: 3 });
});

test("numbers the game cannot produce are refused and not recorded", async () => {
  for (const bad of [{ ...game(500), score: 99_999_999 }, { ...game(500), rows: 400 }, { score: 5 }, "junk", null]) {
    const res = await post(bad);
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe("That score can't have come from the game.");
  }
  expect(store.weeks.size).toBe(0);
});

test("the board: this week's best scores, highest first, ties sharing a rank, the reader's row marked", async () => {
  await post(game(700));
  for (const [login, score] of [["bob", 1500], ["cara", 700], ["dan", 100]] as const) {
    session.value = { userId: 1, login };
    vi.setSystemTime(Date.now() + 1000);
    await post(game(score));
  }
  session.value = { userId: 101, login: "alice" };
  expect(await board()).toEqual({
    game: "stack",
    puzzle: WEEK,
    today: WEEK,
    title: "Week of 7 Dec",
    entries: [
      { rank: 1, login: "bob", photo: "/p/bob", label: "1,500 pts", hard: false, mine: false },
      { rank: 2, login: "alice", photo: null, label: "700 pts", hard: false, mine: true },
      { rank: 2, login: "cara", photo: null, label: "700 pts", hard: false, mine: false },
      { rank: 4, login: "dan", photo: null, label: "100 pts", hard: false, mine: false },
    ],
  });
});

test("Monday 08:00 in Malaysia starts an empty board; last week's is still there to page back to", async () => {
  await post(game(700));
  vi.setSystemTime(Date.UTC(2026, 11, 13, 23, 59, 59)); // Mon 14 Dec 07:59:59 GMT+8
  expect((await board()).entries).toHaveLength(1);
  vi.setSystemTime(Date.UTC(2026, 11, 14, 0, 0, 0)); // Mon 14 Dec 08:00:00 GMT+8
  expect(await board()).toMatchObject({ puzzle: WEEK + 1, today: WEEK + 1, title: "Week of 14 Dec", entries: [] });
  expect(await board(`&puzzle=${WEEK}`)).toMatchObject({ puzzle: WEEK, today: WEEK + 1, title: "Week of 7 Dec", entries: [{ login: "alice" }] });
  expect((await board(`&puzzle=${WEEK + 9}`)).puzzle).toBe(WEEK + 1); // no boards from the future
});

test("no database, or one that fails: 503 with the leaderboard's own words", async () => {
  const words = { error: { kind: "upstream", message: "The leaderboard is unavailable right now." } };
  db.store = null;
  for (const res of [await post(game(500)), await GET(new Request("http://localhost/api/leaderboard?game=stack"))]) {
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual(words);
  }
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.store = { board: async () => Promise.reject(new Error("down")), submit: async () => Promise.reject(new Error("down")) };
  expect((await post(game(500))).status).toBe(503);
  expect((await GET(new Request("http://localhost/api/leaderboard?game=stack"))).status).toBe(503);
  vi.restoreAllMocks();
});
