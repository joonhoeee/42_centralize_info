// Logtime: how long a student was logged in at a cluster seat on each day, from 42's seat sessions.
import { klDay } from "./time";

const KL_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** How many months the calendar shows, the current one included. */
export const MONTHS_SHOWN = 4;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Minutes at a seat per KL day number. A session that crosses midnight is split; one still running counts up to now. */
export function dayMinutes(sessions: { begin_at: string; end_at: string | null }[], now: Date): Record<number, number> {
  const ms: Record<number, number> = {};
  for (const s of sessions) {
    let from = new Date(s.begin_at).getTime();
    const to = Math.min(s.end_at ? new Date(s.end_at).getTime() : now.getTime(), now.getTime());
    while (from < to) {
      const day = klDay(new Date(from));
      const dayEnd = (day + 1) * DAY_MS - KL_OFFSET_MS;
      const until = Math.min(to, dayEnd);
      ms[day] = (ms[day] ?? 0) + (until - from);
      from = until;
    }
  }
  // Two seats at once (a forgotten session) cannot make a day longer than a day.
  return Object.fromEntries(Object.entries(ms).map(([day, value]) => [day, Math.min(1440, Math.round(value / 60000))]));
}

export type Month = { label: string; year: number; month: number; firstDay: number; days: number; lead: number };

/** The month of `now` and the ones before it, oldest first. `lead` is the empty cells before day 1 in a Monday-first week. */
export function monthsBack(now: Date, count: number): Month[] {
  const kl = new Date(now.getTime() + KL_OFFSET_MS);
  const out: Month[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const first = new Date(Date.UTC(kl.getUTCFullYear(), kl.getUTCMonth() - i, 1));
    const year = first.getUTCFullYear();
    const month = first.getUTCMonth();
    out.push({
      label: MONTHS[month],
      year,
      month,
      firstDay: first.getTime() / DAY_MS,
      days: new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
      lead: (first.getUTCDay() + 6) % 7,
    });
  }
  return out;
}

/** "3 h 20 min", "45 min" or "0 min". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
