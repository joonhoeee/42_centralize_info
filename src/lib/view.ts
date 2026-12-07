// Small pure helpers behind the page components, kept here so they can be tested without a browser.
import { floorOfHost } from "./layout";
import { skillPercent } from "./profile";
import { weekGroup } from "./time";
import type { Floor, FloorId, Me, Occupant, Profile, Seat, UpcomingItem } from "./types";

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

/** The floor tab to open first: where the signed-in person is sitting, else the ground floor. */
export function defaultFloor(myHost: string | null): FloorId {
  return (myHost && floorOfHost(myHost)) || "GF";
}

/** Every seat on a floor, each with whoever is logged in there. */
export function seatsWithOccupants(floor: Floor, occ: Occupant[]): { seat: Seat; occupants: Occupant[] }[] {
  const byHost = new Map<string, Occupant[]>();
  for (const o of occ) byHost.set(o.host, [...(byHost.get(o.host) ?? []), o]);
  return floor.seats.map((seat) => ({ seat, occupants: byHost.get(seat.host) ?? [] }));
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
