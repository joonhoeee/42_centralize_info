import type { WeeklyRow, WeeklyStore } from "@/lib/weekly-store";
import { weekOf } from "@/lib/stack/rules";

const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const db = vi.hoisted(() => ({ rush: null as unknown }));
vi.mock("@/lib/ft/sources", () => ({ loadPhotos: async () => new Map([["bob", "/p/bob"]]) }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value }));
vi.mock("@/lib/rush/store", () => ({ rushStore: () => db.rush }));
vi.mock("@/lib/run/store", () => ({ runStore: () => null }));
vi.mock("@/lib/stack/store", () => ({ stackStore: () => null }));
vi.mock("@/lib/games/store", () => ({ scoreStore: () => null }));

import { POST } from "@/app/api/rush/score/route";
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
/** A 30-second run at `wpm`, with `typos` wrong keystrokes on top. */
const run = (wpm: number, typos = 0) => ({ duration: 30, chars: wpm * 2.5, keystrokes: wpm * 2.5 + typos, correct: wpm * 2.5 });
const post = (body: unknown) => POST(new Request("http://localhost/api/rush/score", { method: "POST", body: JSON.stringify(body) }));
const board = async () => (await GET(new Request("http://localhost/api/leaderboard?game=rush"))).json();
let rush: ReturnType<typeof memoryStore>;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  session.value = { userId: 101, login: "alice" };
  db.rush = rush = memoryStore();
});
afterEach(() => vi.useRealTimers());

test("signed out: 401, nothing recorded", async () => {
  session.value = null;
  expect((await post(run(80))).status).toBe(401);
  expect(rush.weeks.size).toBe(0);
});

test("a finished run is recorded in this week under the session's login: WPM as the score, accuracy beside it", async () => {
  const res = await post({ ...run(80, 4), login: "mallory", wpm: 999 });
  expect(res.status).toBe(201);
  expect(await res.json()).toEqual({ week: WEEK, best: 80, improved: true, wpm: 80, accuracy: 98 });
  expect(rush.weeks.get(WEEK)).toEqual([{ login: "alice", score: 80, rows: 98, plays: 1, at: NOW }]);
});

test("practice lengths are refused, saying only 30-second runs are ranked", async () => {
  for (const duration of [15, 60]) {
    const res = await post({ ...run(80), duration });
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe("Only 30-second runs go on the leaderboard.");
  }
  expect(rush.weeks.size).toBe(0);
});

test("a slower run later does not replace the best", async () => {
  await post(run(90));
  expect(await (await post(run(60))).json()).toMatchObject({ best: 90, improved: false, wpm: 60 });
  expect(rush.weeks.get(WEEK)![0]).toMatchObject({ score: 90, rows: 100, plays: 2 });
});

test("numbers the game cannot produce are refused and not recorded", async () => {
  for (const bad of [run(400), { ...run(80), duration: 5 }, { ...run(80), correct: 9999 }, { wpm: 80 }, null]) {
    const res = await post(bad);
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe("That score can't have come from the game.");
  }
  expect(rush.weeks.size).toBe(0);
});

test("the weekly board: fastest first, labelled with WPM and accuracy", async () => {
  await post(run(70, 3));
  session.value = { userId: 102, login: "bob" };
  await post(run(110, 10));
  expect(await board()).toEqual({
    game: "rush", puzzle: WEEK, today: WEEK, title: "Week of 7 Dec",
    entries: [
      { rank: 1, login: "bob", photo: "/p/bob", label: "110 wpm · 96%", hard: false, mine: true },
      { rank: 2, login: "alice", photo: null, label: "70 wpm · 98%", hard: false, mine: false },
    ],
  });
});

test("no database: 503 with the leaderboard's own words", async () => {
  db.rush = null;
  for (const res of [await post(run(80)), await GET(new Request("http://localhost/api/leaderboard?game=rush"))]) {
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: { kind: "upstream", message: "The leaderboard is unavailable right now." } });
  }
});
