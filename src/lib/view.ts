// Small pure helpers behind the page components, kept here so they can be tested without a browser.
import { skillPercent } from "./profile";
import { dateTile, daysUntil, formatLength, formatTime, weekGroup } from "./time";
import type { Floor, Me, Occupant, PeerGroup, Profile, Seat, UpcomingItem } from "./types";

export type UpcomingGroups = { this: UpcomingItem[]; next: UpcomingItem[]; later: UpcomingItem[] };

/** Split upcoming items into this week / next week / later (KL time), soonest first in each. */
export function groupUpcoming(items: UpcomingItem[], now: Date): UpcomingGroups {
  const groups: UpcomingGroups = { this: [], next: [], later: [] };
  for (const item of [...items].sort((a, b) => a.beginAt.localeCompare(b.beginAt))) {
    groups[weekGroup(item.beginAt, now)].push(item);
  }
  return groups;
}

/**
 * Is the person registered for this item? The server's list decides, except right after a
 * click on Register / Unregister, when `overrides` holds the new state until the list reloads.
 */
export function isRegistered(
  item: UpcomingItem,
  me: Pick<Me, "registeredEventIds" | "registeredExamIds"> | null,
  overrides: Record<string, boolean>,
): boolean {
  const override = overrides[`${item.kind}-${item.id}`];
  if (override !== undefined) return override;
  const ids = item.kind === "event" ? me?.registeredEventIds : me?.registeredExamIds;
  return ids?.includes(item.id) ?? false;
}

/** "69 registered · no limit" or "12 of 30 places taken". 42 sends no limit as null (or 0). */
export function peopleLine(item: Pick<UpcomingItem, "subscribers" | "maxPeople">): string {
  if (!item.maxPeople) return `${item.subscribers} registered · no limit`;
  return `${item.subscribers} of ${item.maxPeople} places taken`;
}

/** The event's type in readable form ("meet_up" → "Meet up"), or null when it only says "event". */
export function kindLabel(eventKind: string | null): string | null {
  if (!eventKind || eventKind === "event") return null;
  const words = eventKind.replace(/_/g, " ");
  return words[0].toUpperCase() + words.slice(1);
}

/** The item whose details are open (key is "event-123" or "exam-45"), or null once it has left the list. */
export function openItem(items: UpcomingItem[], key: string | null): UpcomingItem | null {
  if (key === null) return null;
  return items.find((i) => `${i.kind}-${i.id}` === key) ?? null;
}

/** Every seat on a floor, each with whoever is logged in there. */
export function seatsWithOccupants(floor: Floor, occ: Occupant[]): { seat: Seat; occupants: Occupant[] }[] {
  const byHost = new Map<string, Occupant[]>();
  for (const o of occ) byHost.set(o.host, [...(byHost.get(o.host) ?? []), o]);
  return floor.seats.map((seat) => ({ seat, occupants: byHost.get(seat.host) ?? [] }));
}

/** How many seats on a floor have nobody logged in. */
export function freeSeats(floor: Floor, occ: Occupant[]): number {
  return seatsWithOccupants(floor, occ).filter((r) => r.occupants.length === 0).length;
}

/** A steady colour (hue 0-359) for a login, so each person's initials tile is easy to tell apart. */
export function tileHue(login: string): number {
  let hash = 0;
  for (const ch of login) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return hash;
}

/** One row per skill for the profile view: level to two decimals and its percentage bar. */
export function skillRows(skills: Profile["skills"]): { name: string; levelText: string; percent: number }[] {
  return skills.map((s) => ({ name: s.name, levelText: s.level.toFixed(2), percent: skillPercent(s.level).percent }));
}

type Skill = { name: string; level: number };

/** The level the radar's outer ring stands for: the highest skill rounded up, and at least 5 so a beginner's shape is not blown up. */
export function radarMax(skills: Skill[]): number {
  return Math.max(5, Math.ceil(Math.max(0, ...skills.map((s) => s.level))));
}

export type RadarPoint = Skill & {
  /** Where this skill's level sits. The chart's centre is (0, 0). */
  x: number;
  y: number;
  /** The outer end of this skill's spoke. */
  axisX: number;
  axisY: number;
  labelX: number;
  labelY: number;
  anchor: "start" | "middle" | "end";
};

/** One point per skill, the first straight up and the rest clockwise, for a radar of the given radius. */
export function radarPoints(skills: Skill[], radius: number): RadarPoint[] {
  const max = radarMax(skills);
  const labelGap = 10;
  return skills.map((s, i) => {
    const angle = (2 * Math.PI * i) / skills.length;
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const r = (Math.min(Math.max(s.level, 0), max) / max) * radius;
    return {
      ...s,
      x: dx * r,
      y: dy * r,
      axisX: dx * radius,
      axisY: dy * radius,
      labelX: dx * (radius + labelGap),
      labelY: dy * (radius + labelGap),
      anchor: Math.abs(dx) < 0.01 ? "middle" : dx > 0 ? "start" : "end",
    };
  });
}

/** A skill name short enough to sit beside the radar: whole words up to 12 characters, stopping at "&". */
export function shortSkillName(name: string): string {
  const limit = 12;
  const words = name.split(" ");
  if (words[0].length > limit) return words[0].slice(0, limit) + "…";
  let out = words[0];
  for (const word of words.slice(1)) {
    if (word === "&" || out.length + 1 + word.length > limit) break;
    out += " " + word;
  }
  return out;
}

/** What an agenda row says about one event or exam, besides its name. */
export function agendaParts(item: UpcomingItem, now: Date): { weekday: string; day: string; month: string; when: string; length: string | null; people: string } {
  const days = daysUntil(item.beginAt, now);
  const inDays = days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  const ms = new Date(item.endAt).getTime() - new Date(item.beginAt).getTime();
  return { ...dateTile(item.beginAt), when: `${inDays}, ${formatTime(item.beginAt)}`, length: ms > 0 ? formatLength(ms) : null, people: peopleLine(item) };
}

/** Find Peers, narrowed to cadets whose login contains `query` (case and surrounding spaces ignored); projects left empty are dropped. */
export function filterPeers(groups: PeerGroup[], query: string): PeerGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  return groups
    .map((g) => ({ project: g.project, cadets: g.cadets.filter((c) => c.login.includes(q)) }))
    .filter((g) => g.cadets.length > 0);
}
