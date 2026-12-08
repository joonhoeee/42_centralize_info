import { dayMinutes, formatMinutes, monthsBack } from "@/lib/logtime";
import { klDay } from "@/lib/time";

const now = new Date("2026-12-08T04:00:00.000Z"); // Tue 8 Dec, midday KL
const day = (iso: string) => klDay(new Date(iso));

test("a session inside one KL day counts on that day", () => {
  expect(dayMinutes([{ begin_at: "2026-12-07T02:00:00.000Z", end_at: "2026-12-07T05:20:00.000Z" }], now)).toEqual({ [day("2026-12-07T02:00:00.000Z")]: 200 });
});

test("a session across KL midnight is split between the two days", () => {
  // 22:00 on the 6th to 01:30 on the 7th, KL time.
  const out = dayMinutes([{ begin_at: "2026-12-06T14:00:00.000Z", end_at: "2026-12-06T17:30:00.000Z" }], now);
  expect(out).toEqual({ [day("2026-12-06T14:00:00.000Z")]: 120, [day("2026-12-06T17:00:00.000Z")]: 90 });
});

test("a session still running counts up to now, and sessions on one day add up", () => {
  const out = dayMinutes(
    [
      { begin_at: "2026-12-08T01:00:00.000Z", end_at: "2026-12-08T02:00:00.000Z" },
      { begin_at: "2026-12-08T03:00:00.000Z", end_at: null },
    ],
    now,
  );
  expect(out).toEqual({ [day("2026-12-08T03:00:00.000Z")]: 120 });
});

test("overlapping sessions cannot make a day longer than a day, and a backwards one counts nothing", () => {
  const whole = { begin_at: "2026-12-01T16:00:00.000Z", end_at: "2026-12-02T16:00:00.000Z" };
  expect(dayMinutes([whole, whole], now)).toEqual({ [day("2026-12-02T00:00:00.000Z")]: 1440 });
  expect(dayMinutes([{ begin_at: "2026-12-02T16:00:00.000Z", end_at: "2026-12-01T16:00:00.000Z" }], now)).toEqual({});
});

test("the four months up to December 2026, Monday first", () => {
  const months = monthsBack(now, 4);
  expect(months.map((m) => [m.label, m.year, m.days, m.lead])).toEqual([
    ["Sep", 2026, 30, 1],
    ["Oct", 2026, 31, 3],
    ["Nov", 2026, 30, 6],
    ["Dec", 2026, 31, 1],
  ]);
  expect(months[3].firstDay).toBe(day("2026-12-01T04:00:00.000Z"));
  // Early on 1 January KL time is still December in UTC.
  expect(monthsBack(new Date("2026-12-31T17:00:00.000Z"), 2).map((m) => [m.label, m.year])).toEqual([["Dec", 2026], ["Jan", 2027]]);
});

test("formatMinutes", () => {
  expect([0, 45, 60, 200].map(formatMinutes)).toEqual(["0 min", "45 min", "1 h", "3 h 20 min"]);
});
