import { DOTS, COFFEES } from "@/lib/run/engine";
import { MOST_PER_ROUND, plausibleRun } from "@/lib/run/rules";

test("the most one round can give: every dot, every coffee, three black holes on each coffee", () => {
  expect(MOST_PER_ROUND).toBe(DOTS * 10 + COFFEES * (50 + 1400));
});

test("results the game can produce are accepted", () => {
  expect(plausibleRun({ score: 0, round: 1, ticks: 30, ms: 6000 })).toBe(true);
  expect(plausibleRun({ score: MOST_PER_ROUND + 300, round: 2, ticks: 900, ms: 150_000 })).toBe(true);
});

test("results it cannot produce are refused", () => {
  const good = { score: 800, round: 1, ticks: 300, ms: 54_000 };
  for (const bad of [
    null, "x", {}, { ...good, score: -5 }, { ...good, score: 1.5 }, { ...good, round: 0 }, { ...good, ticks: 0 },
    { ...good, score: MOST_PER_ROUND + 10 }, // more than round 1 holds
    { ...good, round: 3 }, // two rounds cleared in 300 ticks
    { ...good, ms: 1000 }, // 300 ticks in a second
  ]) expect(plausibleRun(bad)).toBe(false);
});
