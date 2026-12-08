import { freeSeats, seatsWithOccupants, tileHue } from "@/lib/view";
import { FLOORS } from "@/lib/layout";

const occ = (host: string, login: string) => ({ host, login, photo: null, since: "2026-12-07T01:00:00.000Z" });
const gf = FLOORS[0];

test("seatsWithOccupants returns every seat of the floor, with occupants only where the host matches", () => {
  const rows = seatsWithOccupants(gf, [occ("u82z05s02", "alice"), occ("u81z10s05", "bob")]);
  expect(rows).toHaveLength(32);
  expect(rows.filter((r) => r.occupants.length).map((r) => [r.seat.host, r.occupants[0].login])).toEqual([["u82z05s02", "alice"]]);
});

test("two sessions on one host are both attached to that seat", () => {
  const rows = seatsWithOccupants(gf, [occ("u82z05s02", "alice"), occ("u82z05s02", "carol")]);
  expect(rows.find((r) => r.seat.host === "u82z05s02")!.occupants.map((o) => o.login)).toEqual(["alice", "carol"]);
});

test("freeSeats: seats with nobody on them; two sessions on one seat free up nothing extra", () => {
  expect(freeSeats(gf, [])).toBe(32);
  expect(freeSeats(gf, [occ("u82z05s02", "alice"), occ("u82z05s02", "carol"), occ("u81z10s05", "bob")])).toBe(31);
});

test("tileHue gives each login a steady colour", () => {
  expect(tileHue("alice")).toBe(tileHue("alice"));
  expect(tileHue("alice")).not.toBe(tileHue("bob"));
  for (const login of ["alice", "bob", "hbinti-d", "x"]) {
    expect(tileHue(login)).toBeGreaterThanOrEqual(0);
    expect(tileHue(login)).toBeLessThan(360);
    expect(Number.isInteger(tileHue(login))).toBe(true);
  }
});
