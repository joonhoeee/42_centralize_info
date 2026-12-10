// Shapes for the cluster map, worked out from the seats alone: each floor is a row of cluster rooms (182, 181, 180…)
// and each room holds rows of desks (z01, z04…), both read from the machine names (u81z04s02 = cluster 181, row z04).
import type { Floor, Seat } from "./types";

export type Box = { x: number; y: number; width: number; height: number };
export type Cluster = { name: string; box: Box };
export type Row = { cluster: string; name: string; rotate: number; box: Box };

/** Space between a room's wall and its outermost seat. */
const ROOM_PAD = 10;
/** Space between a desk's edge and its seats. */
const DESK_PAD = 4;

const clusterOf = (host: string) => `1${host.slice(1, 3)}`;
const rowOf = (host: string) => host.slice(3, 6);

/** A seat's four corners on the floor, its tilt applied around its own centre. */
export function seatCorners(floor: Floor, seat: Seat): { x: number; y: number }[] {
  const { w, h } = floor.seat;
  const cx = seat.x + w / 2;
  const cy = seat.y + h / 2;
  const a = ((seat.rotate ?? 0) * Math.PI) / 180;
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([dx, dy]) => ({ x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) }));
}

const bounds = (points: { x: number; y: number }[], pad: number): Box => {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return { x, y, width: Math.max(...xs) + pad - x, height: Math.max(...ys) + pad - y };
};

const groupBy = <T>(items: T[], key: (t: T) => string) => {
  const out = new Map<string, T[]>();
  for (const item of items) out.set(key(item), [...(out.get(key(item)) ?? []), item]);
  return out;
};

/** Width of the aisle between two neighbouring rooms. */
const AISLE = 6;

/**
 * The floor's cluster rooms, left to right. Rooms share one top and height so the floor reads as one strip; outer
 * walls sit ROOM_PAD from the seats, and neighbours meet halfway across the gap between them, split by an aisle.
 */
export function clustersOf(floor: Floor): Cluster[] {
  const all = bounds(floor.seats.flatMap((s) => seatCorners(floor, s)), ROOM_PAD);
  const spans = [...groupBy(floor.seats, (s) => clusterOf(s.host))]
    .map(([name, seats]) => {
      const xs = seats.flatMap((s) => seatCorners(floor, s).map((p) => p.x));
      return { name, left: Math.min(...xs), right: Math.max(...xs) };
    })
    .sort((a, b) => a.left - b.left);
  return spans.map((c, i) => {
    const prev = spans[i - 1];
    const next = spans[i + 1];
    const left = prev ? (prev.right + c.left) / 2 + AISLE / 2 : c.left - ROOM_PAD;
    const right = next ? (c.right + next.left) / 2 - AISLE / 2 : c.right + ROOM_PAD;
    return { name: c.name, box: { x: left, y: all.y, width: right - left, height: all.height } };
  });
}

/**
 * The floor's desks: one per row, wrapping its seats. A tilted row's box is in its own turned frame: draw it with
 * rotate(rotate) around the floor's origin.
 */
export function rowsOf(floor: Floor): Row[] {
  return [...groupBy(floor.seats, (s) => s.host.slice(0, 6))].map(([, seats]) => {
    const rotate = seats[0].rotate ?? 0;
    const a = (-rotate * Math.PI) / 180;
    const turned = seats.flatMap((s) =>
      seatCorners(floor, s).map((p) => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) })),
    );
    return { cluster: clusterOf(seats[0].host), name: rowOf(seats[0].host), rotate, box: bounds(turned, DESK_PAD) };
  });
}

/** The floor's viewBox, [x, y, width, height]: its rooms with a hair of margin, so nothing is clipped. */
export function viewBoxOf(floor: Floor): [number, number, number, number] {
  const boxes = clustersOf(floor).map((c) => c.box);
  const b = bounds(boxes.flatMap((r) => [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y + r.height }]), 2);
  // Room tabs stand TAB_HEIGHT above the rooms; row tags can hang just below the lowest desk.
  return [b.x, b.y - TAB_HEIGHT, b.width, b.height + TAB_HEIGHT + 8];
}

/** How far a room's number tab rises above the room. */
export const TAB_HEIGHT = 38;
