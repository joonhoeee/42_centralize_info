// The pace system: how long a student has for each milestone of the common core.
// 42's API says nothing about it, so the student tells this site their pace and the rest is worked out here.
// The day counts come from an unofficial table (github.com/LLuisPP/deadlines42Public), checked against
// one student's intra page. Freezes and bonus days are not known to this site.
import { klDay } from "./time";
import type { FinishedProject } from "./types";

export const PACES = [8, 12, 15, 18, 22, 24] as const;
export type Pace = (typeof PACES)[number];
export function isPace(n: unknown): n is Pace {
  return PACES.includes(n as Pace);
}

/** Days from the start of the cursus to the end of milestones 0 to 6. The start day itself is day 1. */
const DAYS: Record<Pace, number[]> = {
  8: [8, 32, 54, 90, 141, 212, 244],
  12: [13, 48, 81, 134, 211, 318, 365],
  15: [18, 60, 101, 168, 264, 398, 457],
  18: [24, 72, 121, 201, 316, 478, 548],
  22: [30, 88, 148, 246, 387, 584, 670],
  24: [45, 118, 178, 306, 447, 644, 730],
};
export const LAST_MILESTONE = 6;

/**
 * The projects that close each milestone, as far as they are known. Milestone 1 is inferred from one
 * student's dates. Where the list ends, the site cannot tell that a milestone is finished: the student
 * sets it by hand instead.
 */
const REQUIRED: string[][] = [["Libft"], ["ft_printf", "get_next_line", "push_swap", "Exam Rank 02"]];

/** `milestone` null means "work it out from my projects". */
export type PaceSetting = { pace: Pace; milestone: number | null };
export type PaceStatus = {
  pace: Pace;
  /** The common core is done: no deadline to show. */
  finished: boolean;
  milestone: number;
  /** False when the student set the milestone by hand. */
  auto: boolean;
  /** KL day numbers. `startDay` is when this milestone's clock started. */
  startDay: number;
  deadlineDay: number;
  spent: number;
  allowed: number;
  /** Negative once the deadline has passed. */
  left: number;
  /** The day the whole common core is due. */
  etaDay: number;
  /** One block per milestone, as scheduled from the start of the cursus. */
  segments: { n: number; fromDay: number; toDay: number; done: boolean }[];
};

/** The KL day each passed project was first validated. */
function passedDays(finished: FinishedProject[]): Map<string, number> {
  const days = new Map<string, number>();
  for (const p of finished) {
    if (!p.passed || !p.markedAt) continue;
    const day = klDay(new Date(p.markedAt));
    const had = days.get(p.name);
    if (had === undefined || day < had) days.set(p.name, day);
  }
  return days;
}

export function paceStatus(setting: PaceSetting, core: { beginAt: string; ended: boolean }, finished: FinishedProject[], now: Date): PaceStatus {
  const table = DAYS[setting.pace];
  const begin = klDay(new Date(core.beginAt));
  const deadline = (m: number) => begin + table[m] - 1;
  const today = klDay(now);

  // Auto: walk the milestones whose projects are all passed, remembering when the last one was.
  const passed = passedDays(finished);
  let reached = 0;
  let reachedOn = begin;
  while (reached < REQUIRED.length && REQUIRED[reached].every((name) => passed.has(name))) {
    reachedOn = Math.max(...REQUIRED[reached].map((name) => passed.get(name)!));
    reached++;
  }

  const byHand = setting.milestone !== null && setting.milestone !== reached;
  const milestone = Math.min(LAST_MILESTONE, byHand ? setting.milestone! : reached);
  // Set by hand, the day the previous milestone was really finished is not known: use the day it was due.
  const startDay = byHand ? (milestone === 0 ? begin : deadline(milestone - 1)) : reachedOn;
  const deadlineDay = deadline(milestone);
  return {
    pace: setting.pace,
    finished: core.ended,
    milestone,
    auto: !byHand,
    startDay,
    deadlineDay,
    spent: today - startDay,
    allowed: deadlineDay - startDay,
    left: deadlineDay - today,
    etaDay: deadline(LAST_MILESTONE),
    segments: table.map((_, n) => ({ n, fromDay: n === 0 ? begin : deadline(n - 1) + 1, toDay: deadline(n), done: n < milestone })),
  };
}
