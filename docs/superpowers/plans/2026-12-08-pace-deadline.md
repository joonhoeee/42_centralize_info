# Pace, Logtime and Agenda Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the stale black hole line with intra-style pace, milestone deadline and milestone bar; add a logtime calendar; give Upcoming rows more detail.

**Architecture:** Pure calculations in `src/lib/pace.ts` and `src/lib/logtime.ts` (KL day numbers in, plain objects out). The pace a student sets lives in a Neon table behind `src/lib/pace-store.ts` and `/api/pace`; it is fetched by the browser separately from the cached 42 data. Components draw what the calculations return.

**Tech Stack:** Next.js 15, React 19, TypeScript, plain CSS, Vitest, `@neondatabase/serverless`.

**Spec:** `docs/superpowers/specs/2026-12-08-pace-deadline-design.md`

## Global Constraints

- Days are KL calendar days. Deadline = cursus start day + table days − 1.
- Table (days from start to the end of milestones 0–6): pace 8: 8,32,54,90,141,212,244 · 12: 13,48,81,134,211,318,365 · 15: 18,60,101,168,264,398,457 · 18: 24,72,121,201,316,478,548 · 22: 30,88,148,246,387,584,670 · 24: 45,118,178,306,447,644,730.
- Known lists: milestone 0 `Libft`; milestone 1 `ft_printf`, `get_next_line`, `push_swap`, `Exam Rank 02`. Later ones unknown: auto stops there.
- The login for a saved pace comes from the session only. No database: no pace card, nothing else breaks.
- No new dependencies. No `npm run build` while the dev server runs.
- The black hole line and `blackholedAt` are removed from the page data.

## Review Focus

1. **No database / database down:** `/api/pace` answers `null`; cards render without the pace card. Task 2 test.
2. **A student with no 42cursus, or a finished one:** no pace card / "Common core finished". Task 1 test.
3. **Past the deadline:** negative days left shown as "N days over". Task 1 test.
4. **A seat session crossing midnight or still running:** split by KL day, counted to now. Task 3 test.
5. **A bad pace or milestone in the request (7, "22", 23):** refused with 400, nothing saved. Task 2 test.

---

### Task 1: The pace calculation

**Files:** Create `src/lib/pace.ts`, `tests/pace.test.ts`. Modify `src/lib/time.ts` (export `klDay`, add `formatDay(day: number): string` → "21/12/2026"), `src/lib/types.ts`, `src/lib/ft/trim.ts`, `tests/trim.test.ts` (drop `blackholedAt`; add `core: { beginAt: string; ended: boolean } | null` to `Me` and `Profile`, set only for cursus 21).

**Produces:**
```ts
export const PACES = [8, 12, 15, 18, 22, 24] as const; export type Pace = (typeof PACES)[number];
export function isPace(n: unknown): n is Pace;
export type PaceSetting = { pace: Pace; milestone: number | null }; // null = auto
export type PaceStatus = {
  pace: Pace; finished: boolean; milestone: number; auto: boolean;
  startDay: number; deadlineDay: number; spent: number; allowed: number; left: number; etaDay: number;
  segments: { n: number; fromDay: number; toDay: number; done: boolean }[];
};
export function paceStatus(setting: PaceSetting, core: { beginAt: string; ended: boolean }, finished: FinishedProject[], now: Date): PaceStatus;
```
- [ ] Tests: the owner's case (pace 22, begin `2026-07-27T00:42:00.000Z`, Libft 3 Aug, ft_printf 8 Aug, get_next_line 13 Aug, push_swap and Exam Rank 02 3 Sep, now 8 Dec 2026 KL) → milestone 2, auto, spent 96, allowed 109, left 13, deadline "21/12/2026", eta "26/05/2028"; milestone 0 with nothing done → start = cursus start, allowed 29; a failed Libft does not count; overdue → left negative; milestone set by hand to 3 → start = milestone 2's deadline day; `ended` → finished; segments cover day 0..669 without gaps; every pace's last deadline matches the table.
- [ ] Implement, run `npm test -- tests/pace.test.ts tests/trim.test.ts tests/time.test.ts`, commit.

### Task 2: Saving the pace

**Files:** Create `src/lib/pace-store.ts`, `src/app/api/pace/route.ts`, `tests/routes-pace.test.ts`.

**Produces:** `paceStore(): { get(login): Promise<PaceSetting | null>; set(login, setting): Promise<void> } | null` (table `paces`: login text primary key, pace integer, milestone integer null). `GET /api/pace?login=x` (default: own) → `PaceSetting | null`, `null` also when there is no store or it fails. `PUT /api/pace` body `{ pace, milestone }` → saves for the session's login; 400 on a bad value; 503 with no store.
- [ ] Tests with a fake store: own get/put round trip; another login readable but never writable (a `login` in the PUT body is ignored); bad values 400; no store → GET null, PUT 503; signed out 401.
- [ ] Implement, test, commit.

### Task 3: Logtime

**Files:** Create `src/lib/logtime.ts`, `src/app/api/logtime/route.ts`, `tests/logtime.test.ts`.

**Produces:** `dayMinutes(sessions: { begin_at: string; end_at: string | null }[], now: Date): Record<number, number>` (KL day number → minutes); `monthsBack(now: Date, count: number): { label: string; year: number; month: number; firstDay: number; days: number; lead: number }[]` (oldest first, `lead` = blank cells before day 1 with Monday first); `GET /api/logtime` → `Record<number, number>` for the session's login, from `/users/{login}/locations` with `range[begin_at]` from the first of the month three months back, cached 10 minutes as `logtime:{login}`.
- [ ] Tests: one session inside a day; one crossing KL midnight split in two; a running session counted to now; overlapping sessions not double counted beyond the day's 1440; `monthsBack(8 Dec 2026, 4)` → Sep, Oct, Nov, Dec with days 30, 31, 30, 31 and leads 1, 3, 6, 1.
- [ ] Implement, test, commit.

### Task 4: The cards

**Files:** Create `src/components/PaceCard.tsx` (exports `PaceCard`, `PaceBar`, pure `PaceRing`), `src/components/LogtimeCard.tsx`, `tests/pace-view.test.ts`, `tests/logtime-view.test.ts`. Modify `PersonSummary.tsx`, `Dashboard.tsx`, `ProfileView.tsx`, `Upcoming.tsx`, `src/lib/view.ts` (`agendaParts(item, now)`), `globals.css`, `README.md`, existing view tests.

- [ ] Tests (static markup): the pace card for the owner's case contains "Pace", "22", "21/12/2026", "96 days", "On 109"; overdue shows "days over"; the bar has seven blocks, ticks on 0 and 1, "26/05/2028"; a logtime month shows its label and a title with the time on a day with minutes; `agendaParts` gives weekday/day/month, "in 2 days", length "3 h", seats "12/40"; PersonSummary no longer contains "Blackhole".
- [ ] Implement; layout: Me card | Pace card, the bar full width, Upcoming | Logtime, then search, map, projects. Own card: "Set your pace" picker when nothing is saved, and a small Change control otherwise (pace, and milestone auto/0–6). Profile: card and bar only when that student has a pace.
- [ ] `npm test && npm run typecheck && npm run lint`; commit.
