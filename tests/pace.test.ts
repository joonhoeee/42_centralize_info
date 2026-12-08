import { isPace, PACES, paceStatus } from "@/lib/pace";
import { formatDay, klDay } from "@/lib/time";
import type { FinishedProject } from "@/lib/types";

const core = { beginAt: "2026-07-27T00:42:00.000Z", ended: false };
const now = new Date("2026-12-08T04:00:00.000Z"); // Tue 8 Dec, midday KL
const pass = (name: string, date: string, passed = true): FinishedProject => ({ name, mark: 100, passed, markedAt: `${date}T03:00:00.000Z` });
const milestone1 = [pass("Libft", "2026-08-03"), pass("ft_printf", "2026-08-08"), pass("get_next_line", "2026-08-13"), pass("push_swap", "2026-09-03"), pass("Exam Rank 02", "2026-09-03")];

test("the owner's case matches intra: pace 22, milestone 2, 96 days on 109, due 21/12/2026", () => {
  const s = paceStatus({ pace: 22, milestone: null }, core, [...milestone1, pass("Born2beroot", "2026-09-09")], now);
  expect(s).toMatchObject({ pace: 22, finished: false, milestone: 2, auto: true, spent: 96, allowed: 109, left: 13 });
  expect(formatDay(s.deadlineDay)).toBe("21/12/2026");
  expect(formatDay(s.etaDay)).toBe("26/05/2028");
  expect(formatDay(s.startDay)).toBe("03/09/2026");
});

test("nothing passed yet: milestone 0, counted from the start of the cursus", () => {
  const s = paceStatus({ pace: 22, milestone: null }, core, [], new Date("2026-07-30T04:00:00.000Z"));
  expect(s).toMatchObject({ milestone: 0, spent: 3, allowed: 29, left: 26 });
  expect(formatDay(s.startDay)).toBe("27/07/2026");
});

test("a failed project does not close a milestone, and a retry counts from the first pass", () => {
  expect(paceStatus({ pace: 22, milestone: null }, core, [pass("Libft", "2026-08-03", false)], now).milestone).toBe(0);
  const s = paceStatus({ pace: 22, milestone: null }, core, [pass("Libft", "2026-08-20"), pass("Libft", "2026-08-03")], now);
  expect(s.milestone).toBe(1);
  expect(formatDay(s.startDay)).toBe("03/08/2026");
});

test("past the deadline the days left go negative", () => {
  const s = paceStatus({ pace: 22, milestone: null }, core, milestone1, new Date("2026-12-25T04:00:00.000Z"));
  expect(s.left).toBe(-4);
});

test("a milestone set by hand starts on the day the one before was due", () => {
  const s = paceStatus({ pace: 22, milestone: 3 }, core, milestone1, now);
  expect(s).toMatchObject({ milestone: 3, auto: false, allowed: 98 });
  expect(formatDay(s.startDay)).toBe("21/12/2026");
  expect(s.segments.map((x) => x.done)).toEqual([true, true, true, false, false, false, false]);
  // Setting it to what the site works out anyway is the same as auto.
  expect(paceStatus({ pace: 22, milestone: 2 }, core, milestone1, now)).toMatchObject({ auto: true, spent: 96 });
});

test("a cursus 42 has closed is finished", () => {
  expect(paceStatus({ pace: 22, milestone: null }, { ...core, ended: true }, milestone1, now).finished).toBe(true);
});

test("the blocks run from the first day to the last without gaps, for every pace", () => {
  const totals = { 8: 244, 12: 365, 15: 457, 18: 548, 22: 670, 24: 730 };
  for (const pace of PACES) {
    const s = paceStatus({ pace, milestone: null }, core, [], now);
    const begin = klDay(new Date(core.beginAt));
    expect(s.segments).toHaveLength(7);
    expect(s.segments[0].fromDay).toBe(begin);
    for (let i = 1; i < 7; i++) expect(s.segments[i].fromDay).toBe(s.segments[i - 1].toDay + 1);
    expect(s.segments[6].toDay).toBe(begin + totals[pace] - 1);
    expect(s.etaDay).toBe(s.segments[6].toDay);
  }
});

test("isPace takes only the six paces", () => {
  expect(PACES.every(isPace)).toBe(true);
  for (const bad of [7, 23, "22", null, undefined, 22.5]) expect(isPace(bad)).toBe(false);
});
