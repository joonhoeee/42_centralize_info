// All 42 times are UTC. Everything shown to people uses Kuala Lumpur time.
// Malaysia has no daylight saving, so KL wall-clock time is always UTC+8.
export const KL = "Asia/Kuala_Lumpur";
const KL_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Number of the KL calendar day (days since 1 Jan 1970, KL time). */
export function klDay(d: Date): number {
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

/** "45 min", "3 h" or "1 h 15 min". */
export function formatLength(ms: number): string {
  const minutes = Math.round(ms / 60000);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * When something starts and ends, in KL time: "Fri 11 Dec, 17:45 – 19:00 (1 h 15 min)",
 * or with both days when it runs past midnight. If the end is not after the start
 * (bad data from 42) only the start is shown.
 */
export function formatRange(beginIso: string, endIso: string): string {
  const begin = new Date(beginIso);
  const end = new Date(endIso);
  const day = (d: Date) => dayFmt.format(d).replace(",", "");
  if (!(end.getTime() > begin.getTime())) return `${day(begin)}, ${timeFmt.format(begin)}`;
  const length = formatLength(end.getTime() - begin.getTime());
  if (klDay(begin) === klDay(end)) return `${day(begin)}, ${timeFmt.format(begin)} – ${timeFmt.format(end)} (${length})`;
  return `${day(begin)} ${timeFmt.format(begin)} – ${day(end)} ${timeFmt.format(end)} (${length})`;
}

/** "20 Apr 2027", in KL time. */
export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso));
}

export function minutesAgo(ms: number, now: number): number {
  return Math.max(0, Math.floor((now - ms) / 60000));
}

/** A KL day number as intra writes dates: "21/12/2026". */
export function formatDay(day: number): string {
  const d = new Date(day * DAY_MS);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

const partsFmt = new Intl.DateTimeFormat("en-GB", { timeZone: KL, weekday: "short", day: "numeric", month: "long" });

/** The pieces of a date tile, in KL time: "Thu", "10", "December". */
export function dateTile(iso: string): { weekday: string; day: string; month: string } {
  const parts = Object.fromEntries(partsFmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return { weekday: parts.weekday, day: parts.day, month: parts.month };
}

/** The KL clock time of a moment: "14:30". */
export function formatTime(iso: string): string {
  return timeFmt.format(new Date(iso));
}
