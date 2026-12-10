import { FLOORS } from "@/lib/layout";
import { clustersOf, rowsOf, seatCorners, viewBoxOf } from "@/lib/floorplan";

const byId = (id: string) => FLOORS.find((f) => f.id === id)!;
const inside = (p: { x: number; y: number }, b: { x: number; y: number; width: number; height: number }) =>
  p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;

test("clusters are read from host names, left to right", () => {
  expect(clustersOf(byId("GF")).map((c) => c.name)).toEqual(["182", "181"]);
  expect(clustersOf(byId("1F")).map((c) => c.name)).toEqual(["182", "181", "180"]);
  expect(clustersOf(byId("2F")).map((c) => c.name)).toEqual(["191", "190"]);
  expect(clustersOf(byId("3F")).map((c) => c.name)).toEqual(["191", "190"]);
});

test("every seat, tilted corners included, sits inside its cluster's room", () => {
  for (const floor of FLOORS) {
    const rooms = new Map(clustersOf(floor).map((c) => [c.name, c.box]));
    for (const seat of floor.seats) {
      const room = rooms.get(`1${seat.host.slice(1, 3)}`)!;
      for (const corner of seatCorners(floor, seat)) expect(inside(corner, room)).toBe(true);
    }
  }
});

test("rooms on a floor share one top and height and never overlap", () => {
  for (const floor of FLOORS) {
    const boxes = clustersOf(floor).map((c) => c.box);
    expect(new Set(boxes.map((b) => `${b.y},${b.height}`)).size).toBe(1);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].x).toBeGreaterThan(boxes[i - 1].x + boxes[i - 1].width);
  }
});

test("rows are named as in the host, keep their tilt, and wrap their seats", () => {
  const rows = rowsOf(byId("3F"));
  expect(rows).toHaveLength(8);
  const z04 = rows.find((r) => r.cluster === "190" && r.name === "z04")!;
  expect(z04.rotate).toBe(45);
  expect(rows.find((r) => r.cluster === "191" && r.name === "z04")!.rotate).toBe(0);
  expect(rowsOf(byId("1F"))).toHaveLength(13);
});

test("the viewBox holds every room", () => {
  for (const floor of FLOORS) {
    const [x, y, w, h] = viewBoxOf(floor);
    for (const { box } of clustersOf(floor)) {
      expect(box.x).toBeGreaterThanOrEqual(x);
      expect(box.y).toBeGreaterThanOrEqual(y);
      expect(box.x + box.width).toBeLessThanOrEqual(x + w);
      expect(box.y + box.height).toBeLessThanOrEqual(y + h);
    }
  }
});
