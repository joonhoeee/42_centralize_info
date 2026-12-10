import raw from "@/data/cluster-layout.json";
import type { Floor, FloorId, Occupant } from "./types";

/** The four floors of 42KL: machine names from intra, seat positions from locatepeer.vercel.app; the map draws its own rooms from them (floorplan.ts) (see scripts/layout-from-locatepeer.mjs). */
export const FLOORS = raw.floors as unknown as Floor[];

const hostToFloor = new Map<string, FloorId>();
for (const floor of FLOORS) for (const seat of floor.seats) hostToFloor.set(seat.host, floor.id);

export function floorOfHost(host: string): FloorId | null {
  return hostToFloor.get(host) ?? null;
}

export function countByFloor(occ: Occupant[]): Record<FloorId, number> {
  const counts: Record<FloorId, number> = { GF: 0, "1F": 0, "2F": 0, "3F": 0 };
  for (const o of occ) {
    const floor = floorOfHost(o.host);
    if (floor) counts[floor] += 1;
  }
  return counts;
}

/** Sessions on machines the map does not know about. Shown under the map, never dropped. */
export function unmapped(occ: Occupant[]): Occupant[] {
  return occ.filter((o) => floorOfHost(o.host) === null);
}
