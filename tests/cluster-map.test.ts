import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ClusterMap } from "@/components/ClusterMap";
import { FLOORS } from "@/lib/layout";

const occ = (host: string, login: string, photo: string | null = null) => ({ host, login, photo, since: "2026-12-08T01:00:00.000Z" });
const NOW = 1_800_000_000_000;
const html = (list: ReturnType<typeof occ>[] | null, me: { login: string; host: string | null } | null = null) =>
  renderToStaticMarkup(createElement(ClusterMap, {
    env: list && { data: list, fetchedAt: NOW - 5000, stale: false },
    error: null, me, now: NOW,
  }));

test("all four floors are drawn at once from our own shapes, with no tabs and no borrowed pictures", () => {
  const out = html([]);
  expect(out.match(/<svg/g)).toHaveLength(4);
  expect(out).not.toContain("/floors/");
  for (const name of ["182/181/180, GF", "182/181/180, 1F", "190/191, GF", "190/191, 1F"]) expect(out).toContain(name);
  expect(out).not.toContain('role="tab"');
  expect(out.match(/class="seat"/g)).toHaveLength(149);
});

test("each floor heading counts people and free seats", () => {
  const out = html([occ("u82z05s02", "alice"), occ("u82z05s02", "carol"), occ("u81z08s01", "bob")]);
  expect(out).toContain("2 here, 31 free"); // GF: two sessions on one seat
  expect(out).toContain("1 here, 54 free"); // 1F
  expect(out).toContain("0 here, 29 free");
  expect(out).toContain("0 here, 33 free");
  expect(out).toContain("3 in clusters now");
});

test("a taken seat links to the profile and names everyone on it", () => {
  const out = html([occ("u82z05s02", "alice"), occ("u82z05s02", "carol")]);
  expect(out).toContain('href="/u/alice"');
  expect(out).toContain("<title>alice, carol · u82z05s02</title>");
});

test("initials are drawn even when there is a photo, so a photo that fails to load still shows who it is", () => {
  const out = html([occ("u82z05s02", "alice", "https://cdn.intra.42.fr/users/x/alice.jpg")]);
  expect(out).toContain('href="https://cdn.intra.42.fr/users/x/alice.jpg"');
  expect(out).toMatch(/class="seat-initials"[^>]*>al</);
  expect(out).toContain('clip-path="url(#seat-clip-GF)"');
});

test("only my own seat is ringed", () => {
  const list = [occ("u82z05s02", "alice"), occ("u81z08s01", "bob")];
  expect(html(list, { login: "bob", host: "u81z08s01" }).match(/class="seat-mine"/g)).toHaveLength(1);
  expect(html(list, null)).not.toContain("seat-mine");
});

test("a tilted seat turns around its own centre", () => {
  const floor = FLOORS[3];
  const seat = floor.seats.find((s) => s.host === "u90z04s06")!;
  const cx = seat.x + floor.seat.w / 2;
  const cy = seat.y + floor.seat.h / 2;
  expect(html([])).toContain(`transform="rotate(45 ${cx} ${cy})"`);
});

test("a session on an unknown machine is listed under the map", () => {
  const out = html([occ("u99z01s01", "dave")]);
  expect(out).toContain("Not on map: dave @ u99z01s01");
  expect(out).toContain("0 here, 32 free");
});

test("before anything has loaded the floors and empty seats are still there", () => {
  const out = html(null);
  expect(out.match(/<svg/g)).toHaveLength(4);
  expect(out.match(/class="seat"/g)).toHaveLength(149);
  expect(out).toContain("0 here, 55 free");
  expect(out).not.toContain("in clusters now");
});

test("each floor shows its clusters as numbered rooms and its rows by host name", () => {
  const out = html([]);
  expect(out.match(/data-cluster=/g)).toHaveLength(9);
  expect(out).toMatch(/class="room-number"[^>]*>180</);
  expect(out).toContain(">z05<");
});

test("the seat positions are credited", () => {
  expect(html([])).toContain("Seat positions from locatepeer.vercel.app");
});
