import { plausible, weekOf, weekStart, weekTitle } from "@/lib/stack/rules";

test("the week turns over on Monday 08:00 in Malaysia, which is Monday 00:00 UTC", () => {
  const sundayNight = Date.UTC(2026, 11, 13, 23, 59, 59); // Mon 14 Dec 07:59:59 GMT+8
  const mondayMorning = Date.UTC(2026, 11, 14, 0, 0, 0); // Mon 14 Dec 08:00:00 GMT+8
  expect(weekOf(mondayMorning)).toBe(weekOf(sundayNight) + 1);
  expect(weekOf(Date.UTC(2026, 11, 20, 23, 59, 59))).toBe(weekOf(mondayMorning));
  expect(weekStart(weekOf(sundayNight))).toBe(Date.UTC(2026, 11, 7));
});

test("a week is named after its Monday", () => {
  expect(weekTitle(weekOf(Date.UTC(2026, 11, 8, 3)))).toBe("Week of 7 Dec");
});

test("results the game can produce are accepted", () => {
  expect(plausible({ score: 0, rows: 0, placed: 1, ms: 5000 })).toBe(true);
  expect(plausible({ score: 12_340, rows: 37, placed: 120, ms: 180_000 })).toBe(true);
});

test("results it cannot produce are refused", () => {
  const good = { score: 1000, rows: 5, placed: 40, ms: 60_000 };
  for (const bad of [
    null, "x", {}, { ...good, score: -1 }, { ...good, score: 10.5 }, { ...good, rows: "5" },
    { ...good, placed: 0 },
    { ...good, rows: 30 }, // 40 shapes cannot fill 30 rows
    { ...good, score: 9_999_999 }, // far above what 5 rows and 40 drops can give
    { ...good, ms: 1000 }, // 40 shapes in a second
  ]) expect(plausible(bad)).toBe(false);
});
