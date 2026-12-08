import { FLOORS, floorOfHost, countByFloor, unmapped } from "@/lib/layout";

const occ = (host: string, login = "alice") => ({ host, login, photo: null, since: "2026-12-07T01:00:00.000Z" });

test("layout has 149 unique seats on four floors", () => {
  const hosts = FLOORS.flatMap((f) => f.seats.map((s) => s.host));
  expect(FLOORS.map((f) => [f.id, f.seats.length])).toEqual([["GF", 32], ["1F", 55], ["2F", 29], ["3F", 33]]);
  expect(new Set(hosts).size).toBe(149);
});

test("floorOfHost", () => {
  expect(floorOfHost("u82z05s02")).toBe("GF");
  expect(floorOfHost("u81z10s05")).toBe("1F");
  expect(floorOfHost("u90z03s04")).toBe("2F");
  expect(floorOfHost("u90z06s01")).toBe("3F");
  expect(floorOfHost("u99z01s01")).toBeNull();
});

test("counts per floor; unknown hosts are kept aside, not dropped", () => {
  const list = [occ("u82z05s02"), occ("u82z05s06", "bob"), occ("u81z10s05", "carol"), occ("u99z01s01", "dave")];
  expect(countByFloor(list)).toEqual({ GF: 2, "1F": 1, "2F": 0, "3F": 0 });
  expect(unmapped(list).map((o) => o.login)).toEqual(["dave"]);
});

test("same login on two hosts counts twice", () => {
  expect(countByFloor([occ("u82z05s02"), occ("u82z05s06")]).GF).toBe(2);
});

test("each floor has its name, picture and drawing size", () => {
  expect(FLOORS.map((f) => [f.id, f.name, f.image, f.width, f.height])).toEqual([
    ["GF", "182/181/180, GF", "/floors/182-181-180GF.svg", 1055, 567],
    ["1F", "182/181/180, 1F", "/floors/182-181-1801F.svg", 1056, 524],
    ["2F", "190/191, GF", "/floors/190-191GF.svg", 1056, 565],
    ["3F", "190/191, 1F", "/floors/190-1911F.svg", 1056, 531],
  ]);
});

test("seats are 3.42% of the drawing wide and 6% tall", () => {
  for (const f of FLOORS) {
    expect(f.seat.w).toBeCloseTo(f.width * 0.0342, 1);
    expect(f.seat.h).toBeCloseTo(f.height * 0.06, 1);
  }
});

test("seats sit where locatepeer puts them", () => {
  const at = (host: string) => FLOORS.flatMap((f) => f.seats).find((s) => s.host === host)!;
  expect(at("u82z05s06").x).toBeCloseTo(15.8, 0); // GF: left 1.5%, top 5%
  expect(at("u82z05s06").y).toBeCloseTo(28.4, 0);
  expect(at("u81z08s01").x).toBeCloseTo(348.5, 0); // 1F: left 33%, top 88%
  expect(at("u81z08s01").y).toBeCloseTo(461.1, 0);
  expect(at("u81z10s01").x).toBeCloseTo(480.5, 0); // locatepeer's u81z09s01: left 45.5%, top 28%
  expect(at("u81z10s01").y).toBeCloseTo(146.7, 0);
});

test("only the slanted-wing seats are tilted", () => {
  const tilted = (id: string) => FLOORS.find((f) => f.id === id)!.seats.filter((s) => s.rotate);
  expect(tilted("GF")).toHaveLength(0);
  expect(tilted("1F").map((s) => s.rotate)).toEqual([40, 40, 40, 40, 40, 40]);
  expect(tilted("2F").map((s) => s.rotate)).toEqual([40, 40]);
  expect(tilted("3F")).toHaveLength(10);
  expect(new Set(tilted("3F").map((s) => s.rotate))).toEqual(new Set([45]));
});

test("every seat is inside its drawing", () => {
  for (const f of FLOORS) for (const s of f.seats) {
    expect(s.x).toBeGreaterThanOrEqual(0);
    expect(s.y).toBeGreaterThanOrEqual(0);
    expect(s.x + f.seat.w).toBeLessThanOrEqual(f.width);
    expect(s.y + f.seat.h).toBeLessThanOrEqual(f.height);
  }
});

test("no seat was lost or renamed", () => {
  const hosts = FLOORS.flatMap((f) => f.seats.map((s) => s.host));
  expect(hosts.filter((h) => h.startsWith("u81z09"))).toEqual([]);
  expect(hosts.filter((h) => h.startsWith("u81z10")).sort()).toEqual(["u81z10s01", "u81z10s02", "u81z10s03", "u81z10s04", "u81z10s05", "u81z10s06"]);
});

test("u81z08s04 sits beside u81z08s01, with s03 above it (corrected by hand: intra and locatepeer have these two swapped)", () => {
  const at = (host: string) => FLOORS.flatMap((f) => f.seats).find((s) => s.host === host)!;
  expect(at("u81z08s04").y).toBe(at("u81z08s01").y);
  expect(at("u81z08s04").x).toBeLessThan(at("u81z08s01").x);
  expect(at("u81z08s03").x).toBe(at("u81z08s04").x);
  expect(at("u81z08s03").y).toBe(at("u81z08s02").y);
});
