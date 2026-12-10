import type { WeeklyRow, WeeklyStore } from "@/lib/weekly-store";
import { weekOf } from "@/lib/stack/rules";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ run: null as unknown, stack: null as unknown }));
vi.mock("@/lib/ft/sources", () => ({ loadPhotos: async () => new Map([["bob", "/p/bob"]]) }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/run/store", () => ({ runStore: () => db.run }));
vi.mock("@/lib/stack/store", () => ({ stackStore: () => db.stack }));
vi.mock("@/lib/games/store", () => ({ scoreStore: () => null }));

import { POST } from "@/app/api/run/score/route";
import { GET } from "@/app/api/leaderboard/route";

function memoryStore(): WeeklyStore & { weeks: Map<number, WeeklyRow[]> } {
  const weeks = new Map<number, WeeklyRow[]>();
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

const NOW = Date.UTC(2026, 11, 8, 3);
const WEEK = weekOf(NOW);
const game = (score: number) => ({ score, round: 1, ticks: 400, ms: 72_000 });
const post = (body: unknown) => POST(new Request("http://localhost/api/run/score", { method: "POST", body: JSON.stringify(body) }));
const board = async (which = "run") => (await GET(new Request("http://localhost/api/leaderboard?game=" + which))).json();
let run: ReturnType<typeof memoryStore>;
let stack: ReturnType<typeof memoryStore>;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  session.value = { userId: 101, login: "alice" };
  db.run = run = memoryStore();
  db.stack = stack = memoryStore();
});
afterEach(() => vi.useRealTimers());

test("signed out: 401, nothing recorded", async () => {
  session.value = null;
  expect((await post(game(500))).status).toBe(401);
  expect(run.weeks.size).toBe(0);
});

test("a finished game is recorded in this week under the session's login, with the round reached", async () => {
  const res = await post({ ...game(500), round: 1, login: "mallory" });
  expect(res.status).toBe(201);
  expect(await res.json()).toEqual({ week: WEEK, best: 500, improved: true });
  expect(run.weeks.get(WEEK)).toEqual([{ login: "alice", score: 500, rows: 1, plays: 1, at: NOW }]);
});

test("a worse game later does not replace the best", async () => {
  await post(game(900));
  expect(await (await post(game(300))).json()).toEqual({ week: WEEK, best: 900, improved: false });
  expect(run.weeks.get(WEEK)![0]).toMatchObject({ score: 900, plays: 2 });
});

test("numbers the game cannot produce are refused and not recorded", async () => {
  for (const bad of [{ ...game(500), score: 9_999_999 }, { ...game(500), round: 40 }, { score: 5 }, null]) {
    const res = await post(bad);
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe("That score can't have come from the game.");
  }
  expect(run.weeks.size).toBe(0);
});

test("the two games keep separate weekly boards", async () => {
  await post(game(700));
  await stack.submit(WEEK, "bob", { score: 4000, rows: 12 }, NOW);
  expect(await board("run")).toEqual({
    game: "run", puzzle: WEEK, today: WEEK, title: "Week of 7 Dec",
    entries: [{ rank: 1, login: "alice", photo: null, label: "700 pts", hard: false, mine: true }],
  });
  expect(await board("stack")).toMatchObject({ game: "stack", entries: [{ login: "bob", photo: "/p/bob", label: "4,000 pts", mine: false }] });
});

test("no database: 503 with the leaderboard's own words", async () => {
  db.run = null;
  for (const res of [await post(game(500)), await GET(new Request("http://localhost/api/leaderboard?game=run"))]) {
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: { kind: "upstream", message: "The leaderboard is unavailable right now." } });
  }
});
