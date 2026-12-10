import { FLOORS } from "@/lib/layout";
import { FLOOR_VIEWBOX, clusterLabels, rowsOf, seatCorners, shapesOf } from "@/lib/floorplan";

const byId = (id: string) => FLOORS.find((f) => f.id === id)!;

test("cluster labels are read from host names, left to right, centred over their seats", () => {
  expect(clusterLabels(byId("GF")).map((c) => c.name)).toEqual(["182", "181"]);
  expect(clusterLabels(byId("1F")).map((c) => c.name)).toEqual(["182", "181", "180"]);
  expect(clusterLabels(byId("2F")).map((c) => c.name)).toEqual(["191", "190"]);
  for (const floor of FLOORS)
    for (const label of clusterLabels(floor)) {
      const xs = floor.seats.filter((s) => `1${s.host.slice(1, 3)}` === label.name).flatMap((s) => seatCorners(floor, s).map((p) => p.x));
      expect(label.x).toBeCloseTo((Math.min(...xs) + Math.max(...xs)) / 2, 5);
    }
});

test("every floor shares one viewBox, so all four are drawn at the same scale and hold every seat", () => {
  const [x, y, w, h] = FLOOR_VIEWBOX;
  for (const floor of FLOORS) {
    expect(floor.width).toBeLessThanOrEqual(w);
    for (const seat of floor.seats) for (const c of seatCorners(floor, seat)) {
      expect(c.x).toBeGreaterThanOrEqual(x);
      expect(c.y).toBeGreaterThanOrEqual(y);
      expect(c.x).toBeLessThanOrEqual(x + w);
      expect(c.y).toBeLessThanOrEqual(y + h);
    }
  }
});

test("each floor has its walls, toilets and stairs", () => {
  expect(FLOORS.map((f) => shapesOf(f).toilets.length)).toEqual([3, 3, 2, 3]);
  for (const floor of FLOORS) {
    const s = shapesOf(floor);
    expect(s.walls.length).toBeGreaterThan(0);
    expect(s.floor.length).toBeGreaterThan(0);
    expect(s.stairs.length).toBeGreaterThan(0);
  }
});

test("rows are named as in the host and keep their tilt", () => {
  const rows = rowsOf(byId("3F"));
  expect(rows).toHaveLength(8);
  expect(rows.find((r) => r.cluster === "190" && r.name === "z04")!.rotate).toBe(45);
  expect(rows.find((r) => r.cluster === "191" && r.name === "z04")!.rotate).toBe(0);
  expect(rowsOf(byId("1F"))).toHaveLength(13);
});
