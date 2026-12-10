import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { barMonths, PaceBar, PaceCountdown } from "@/components/PaceCard";
import { LogtimeMonths } from "@/components/LogtimeCard";
import { PersonSummary } from "@/components/PersonSummary";
import { duplicateKeys } from "./fixtures/keys";
import { paceStatus } from "@/lib/pace";
import { klDay } from "@/lib/time";
import { agendaParts } from "@/lib/view";
import type { FinishedProject, UpcomingItem } from "@/lib/types";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) => createElement("a", { href, ...rest }, children as never),
}));

const core = { beginAt: "2026-07-27T00:42:00.000Z", ended: false };
const now = new Date("2026-12-08T04:00:00.000Z");
const pass = (name: string, date: string): FinishedProject => ({ name, mark: 100, passed: true, markedAt: `${date}T03:00:00.000Z` });
const done = [pass("Libft", "2026-08-03"), pass("ft_printf", "2026-08-08"), pass("get_next_line", "2026-08-13"), pass("push_swap", "2026-09-03"), pass("Exam Rank 02", "2026-09-03")];
const status = paceStatus({ pace: 22, milestone: null }, core, done, now);

test("the countdown leads with days left, then the deadline, days used of days allowed, and the pace", () => {
  const out = renderToStaticMarkup(createElement(PaceCountdown, { status }));
  for (const text of ["13 days left", "Milestone 2 deadline: ", "21/12/2026", "96 days used of 109", "Pace 22 months", "estimate"]) expect(out).toContain(text);
  expect(out.indexOf("13 days left")).toBeLessThan(out.indexOf("Milestone 2 deadline"));
});

test("past the deadline it says how many days over, and a finished core has no deadline", () => {
  const late = paceStatus({ pace: 22, milestone: null }, core, done, new Date("2026-12-25T04:00:00.000Z"));
  const lateOut = renderToStaticMarkup(createElement(PaceCountdown, { status: late }));
  expect(lateOut).toContain("4 days over");
  expect(lateOut).toContain('class="countdown over"');
  const finished = renderToStaticMarkup(createElement(PaceCountdown, { status: { ...status, finished: true } }));
  expect(finished).toContain("Common core finished");
  expect(finished).not.toContain("deadline:");
});

test("the bar has a block per milestone, ticks on the finished ones, the end date and a line at today", () => {
  const out = renderToStaticMarkup(createElement(PaceBar, { status, today: klDay(now) }));
  expect(out.match(/<li /g)).toHaveLength(7);
  expect(out.match(/class="done"/g)).toHaveLength(2);
  expect(out.match(/class="current"/g)).toHaveLength(1);
  expect(out).toContain("26/05/2028");
  expect(out).toContain("Milestone 2: due 21/12/2026");
  expect(out).toContain("pace-today");
});

test("the months along the bar start at the cursus month and stay inside it", () => {
  const months = barMonths(status.segments[0].fromDay, status.etaDay);
  expect(months.map((m) => m.label).slice(0, 7)).toEqual(["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan"]);
  expect(months.at(-1)!.label).toBe("May");
  expect(months.every((m) => m.at >= 0 && m.at < 1)).toBe(true);
});

test("the logtime calendar shows four months, each day's time on hover and the month's total", () => {
  const out = renderToStaticMarkup(createElement(LogtimeMonths, { minutes: { [klDay(new Date("2026-12-07T04:00:00.000Z"))]: 200, [klDay(new Date("2026-12-08T04:00:00.000Z"))]: 40 }, now: now.getTime() }));
  for (const label of ["Sep", "Oct", "Nov", "Dec"]) expect(out).toContain(`<b>${label}</b>`);
  expect(out).toContain('title="7 Dec: 3 h 20 min"');
  expect(out).toContain('title="6 Dec: 0 min"');
  expect(out).toContain("4 h");
  expect(out.match(/class="on"/g)).toHaveLength(2);
});

test("an agenda row says the day, how soon, how long and how many", () => {
  const exam: UpcomingItem = { kind: "exam", id: 1, name: "Cadet Ranking Exam", location: "181-GF", beginAt: "2026-12-10T06:30:00.000Z", endAt: "2026-12-10T09:30:00.000Z", subscribers: 12, maxPeople: 40, description: null, eventKind: null, projects: ["Exam Rank 02"] };
  expect(agendaParts(exam, now)).toEqual({ weekday: "Thu", day: "10", month: "December", when: "in 2 days, 14:30", length: "3 h", people: "12 of 40 places taken" });
  expect(agendaParts({ ...exam, beginAt: "2026-12-08T09:00:00.000Z", endAt: "2026-12-08T09:00:00.000Z" }, now)).toMatchObject({ when: "today, 17:00", length: null });
  expect(agendaParts({ ...exam, beginAt: "2026-12-09T09:00:00.000Z" }, now).when).toBe("tomorrow, 17:00");
});

test("the student summary no longer shows a black hole date", () => {
  const out = renderToStaticMarkup(createElement(PersonSummary, { person: { login: "alice", fullName: "Alice Tan", photo: null, level: 3.05, grade: "Cadet", inProgress: [], evalPoints: 1, wallet: 2 } }));
  expect(out.toLowerCase()).not.toContain("blackhole");
  expect(out).toContain("Level 3.05");
});

const bob = { login: "bob", fullName: "Bob Lee", photo: null, level: 3, grade: "Cadet", inProgress: [{ name: "minishell", slug: "42cursus-minishell" }, { name: "cub3d" }], evalPoints: 1, wallet: 2 };

test("in-progress projects link to the person's intra page, and a project with no slug stays plain", () => {
  const out = renderToStaticMarkup(createElement(PersonSummary, { person: bob }));
  expect(out).toContain('href="https://projects.intra.42.fr/42cursus-minishell/bob"');
  expect(out).toContain("</a>, cub3d in progress · ");
});

test("with a profile link, the photo and name open the profile and no link is nested inside another", () => {
  const out = renderToStaticMarkup(createElement(PersonSummary, { person: bob, profileHref: "/u/bob" }));
  expect(out.match(/href="\/u\/bob"/g)).toHaveLength(2);
  expect(out).toContain('title="Open my profile"');
  expect(/<a[^>]*>(?:(?!<\/a>)[\s\S])*<a/.test(out)).toBe(false);
});

test("the same project twice in one person's list gets two distinct keys", () => {
  const twice = { ...bob, inProgress: [{ name: "minishell", slug: "42cursus-minishell" }, { name: "minishell", slug: "42cursus-minishell" }] };
  expect(duplicateKeys(PersonSummary({ person: twice }))).toEqual([]);
});
