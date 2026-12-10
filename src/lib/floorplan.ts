// Shapes for the cluster map: the building (walls, toilets, stairs, side rooms, from floor-shapes.json) and what is
// read from the machine names (u81z04s02 = cluster 181, row z04): a label per cluster and a desk per row.
import shapes from "@/data/floor-shapes.json";
import type { Floor, FloorId, Seat } from "./types";

export type Box = { x: number; y: number; width: number; height: number };
export type ClusterLabel = { name: string; x: number };
export type Spot = { d: string; cx: number; cy: number };
export type FloorShapes = { floor: string[]; rooms: string[]; toilets: Spot[]; stairs: Spot[]; walls: string[]; labels: { text: string; x: number; y: number }[] };

/**
 * One viewBox for every floor, [x, y, width, height], so all four are drawn at the same scale: the widest and tallest
 * plan, plus a band on top for the cluster names.
 */
export const FLOOR_VIEWBOX: [number, number, number, number] = [0, -44, 1056, 611];

/** The building's shapes on one floor. */
export const shapesOf = (floor: Floor): FloorShapes => (shapes.floors as Record<FloorId, FloorShapes>)[floor.id];

export type Row = { cluster: string; name: string; rotate: number; box: Box };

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

/** The floor's clusters, left to right, each named over the middle of its seats. */
export function clusterLabels(floor: Floor): ClusterLabel[] {
  return [...groupBy(floor.seats, (s) => clusterOf(s.host))]
    .map(([name, seats]) => {
      const xs = seats.flatMap((s) => seatCorners(floor, s).map((p) => p.x));
      return { name, x: (Math.min(...xs) + Math.max(...xs)) / 2 };
    })
    .sort((a, b) => a.x - b.x);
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
