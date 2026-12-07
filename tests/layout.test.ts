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
