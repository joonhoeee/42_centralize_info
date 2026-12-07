// All 42 times are UTC. Everything shown to people uses Kuala Lumpur time.
// Malaysia has no daylight saving, so KL wall-clock time is always UTC+8.
export const KL = "Asia/Kuala_Lumpur";
const KL_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Number of the KL calendar day (days since 1 Jan 1970, KL time). */
function klDay(d: Date): number {
  return Math.floor((d.getTime() + KL_OFFSET_MS) / DAY_MS);
}

/** KL day number of the Monday that starts the week containing `d`. */
function klWeekStart(d: Date): number {
  const day = klDay(d);
  const weekday = (((day + 3) % 7) + 7) % 7; // 0 = Monday (1 Jan 1970 was a Thursday)
  return day - weekday;
}

export function weekGroup(iso: string, now: Date): "this" | "next" | "later" {
  const weeksAhead = (klWeekStart(new Date(iso)) - klWeekStart(now)) / 7;
  if (weeksAhead <= 0) return "this";
  if (weeksAhead === 1) return "next";
  return "later";
}

/** Whole KL calendar days from now until `iso`. Negative when it is in the past. */
export function daysUntil(iso: string, now: Date): number {
  return klDay(new Date(iso)) - klDay(now);
}

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: KL, hour: "2-digit", minute: "2-digit", hour12: false });
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: KL, weekday: "short", day: "numeric", month: "short" });
const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: KL, day: "numeric", month: "short", year: "numeric" });

/** "Today 17:00", "Tomorrow 14:30" or "Fri 11 Dec 17:45", in KL time. */
export function formatWhen(iso: string, now: Date): string {
  const d = new Date(iso);
  const time = timeFmt.format(d);
  const days = daysUntil(iso, now);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Tomorrow ${time}`;
  return `${dayFmt.format(d).replace(",", "")} ${time}`;
}

/** "20 Apr 2027", in KL time. */
export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso));
}

export function minutesAgo(ms: number, now: number): number {
  return Math.max(0, Math.floor((now - ms) / 60000));
}
