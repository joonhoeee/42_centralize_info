// Small pure helpers behind the page components, kept here so they can be tested without a browser.
import { floorOfHost } from "./layout";
import { skillPercent } from "./profile";
import { weekGroup } from "./time";
import type { Floor, FloorId, Occupant, Profile, Seat, UpcomingItem } from "./types";

export type UpcomingGroups = { this: UpcomingItem[]; next: UpcomingItem[]; later: UpcomingItem[] };

/** Split upcoming items into this week / next week / later (KL time), soonest first in each. */
export function groupUpcoming(items: UpcomingItem[], now: Date): UpcomingGroups {
  const groups: UpcomingGroups = { this: [], next: [], later: [] };
  for (const item of [...items].sort((a, b) => a.beginAt.localeCompare(b.beginAt))) {
    groups[weekGroup(item.beginAt, now)].push(item);
  }
  return groups;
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

/** One row per skill for the profile view: level to two decimals and its percentage bar. */
export function skillRows(skills: Profile["skills"]): { name: string; levelText: string; percent: number }[] {
  return skills.map((s) => ({ name: s.name, levelText: s.level.toFixed(2), percent: skillPercent(s.level).percent }));
}
