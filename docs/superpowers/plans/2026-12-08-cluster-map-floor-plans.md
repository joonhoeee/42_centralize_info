# Cluster Map Floor Plans Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show all four 42KL floors at once on `/map`, each drawn on the real floor plan from locatepeer, with seats in locatepeer's exact positions.

**Architecture:** The four floor drawings become static files. `src/data/cluster-layout.json` is regenerated from locatepeer's page so every seat is in the drawing's own units. `ClusterMap` renders one SVG per floor (drawing as an `<image>`, seats on top) in a two-column grid, with no tabs.

**Tech Stack:** Next.js 15 (app router), React 19, TypeScript, plain CSS in `src/app/globals.css`, Vitest (node environment).

**Spec:** `docs/superpowers/specs/2026-12-08-cluster-map-floor-plans-design.md`

## Global Constraints

- No new requests to 42. `/api/locations`, `/api/me` and `usePolling` are not touched.
- No new npm dependencies.
- All 149 hosts in today's `src/data/cluster-layout.json` stay, with the same spelling. In particular the six seats locatepeer calls `u81z09s01`–`s06` keep our names `u81z10s01`–`s06`.
- Floor names shown, in order: `182/181/180, GF`, `182/181/180, 1F`, `190/191, GF`, `190/191, 1F`. Internal ids stay `GF`, `1F`, `2F`, `3F`.
- Seat size is 3.42% of the drawing's width by 6% of its height. Tilted seats turn around their own centre.
- The drawings are used unchanged. Credit text under the map: `Floor plans from locatepeer.vercel.app`.
- The page keeps its own light/dark background. Drawings and empty seats keep fixed light colours in both themes.
- Comments and UI text in plain words, as in the rest of the code.
- Do not commit a copy of locatepeer's page.

## Review Focus

1. **A photo that fails to load.** The seat must still show who is there: the coloured tile and initials are drawn under every photo. Pinned in Task 2 ("initials are drawn even when there is a photo").
2. **Two sessions on one machine.** One taken seat, both logins in its tooltip, the free count drops by one, not two. Pinned in Task 1 (`freeSeats`) and Task 2.
3. **Nothing loaded yet, or 42 is down** (`env` is null). All four drawings and every empty seat still render, counts read 0. Pinned in Task 2.
4. **A session on a machine the map does not know.** Listed under "Not on map", never dropped, never counted on a floor. Pinned in Task 2.
5. **A phone-width screen.** One column, no sideways scrolling, headings wrap. No automated test: checked by eye in Task 2, Step 7.

---

### Task 1: Floor pictures, seat data and helpers

After this task `npm test` passes. `npm run typecheck` fails in `src/components/ClusterMap.tsx` only; Task 2 fixes it.

**Files:**
- Create: `public/floors/182-181-180GF.svg`, `public/floors/182-181-1801F.svg`, `public/floors/190-191GF.svg`, `public/floors/190-1911F.svg`
- Create: `scripts/layout-from-locatepeer.mjs`
- Modify: `src/data/cluster-layout.json` (regenerated), `src/lib/types.ts:1-8`, `src/lib/view.ts`
- Test: `tests/layout.test.ts`, `tests/map-view.test.ts`

**Interfaces:**
- Produces, in `src/lib/types.ts`:
  ```ts
  export type Seat = { host: string; x: number; y: number; rotate?: number }; // rotate in degrees, around the seat's centre
  export type Floor = {
    id: FloorId;
    name: string;   // "182/181/180, GF"
    image: string;  // "/floors/182-181-180GF.svg"
    width: number;  // the drawing's size, also the SVG viewBox
    height: number;
    seat: { w: number; h: number };
    seats: Seat[];
  };
  ```
- Produces, in `src/lib/view.ts`: `freeSeats(floor: Floor, occ: Occupant[]): number` (seats with nobody logged in). `defaultFloor` is removed.
- Unchanged: `FLOORS`, `floorOfHost`, `countByFloor`, `unmapped` in `src/lib/layout.ts`; `seatsWithOccupants`, `tileHue` in `src/lib/view.ts`.

- [ ] **Step 1: Add the four drawings**

Copy them from the session scratchpad folder `locatepeer/` if it still exists, otherwise download each from `https://locatepeer.vercel.app/assets/<file>` into `public/floors/`. Save the page itself (`https://locatepeer.vercel.app/`) to a temporary file outside the repo for Step 4.

Check: `grep -c "<script" public/floors/*.svg` prints `0` for every file, and the `viewBox` sizes are 1055×567, 1056×524, 1056×565, 1056×531 in the order listed above.

- [ ] **Step 2: Write the failing tests**

In `tests/layout.test.ts`, keep the four existing tests and add:

```ts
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
```

In `tests/map-view.test.ts`, delete the `defaultFloor` test and its import, and add:

```ts
test("freeSeats: seats with nobody on them; two sessions on one seat free up nothing extra", () => {
  expect(freeSeats(gf, [])).toBe(32);
  expect(freeSeats(gf, [occ("u82z05s02", "alice"), occ("u82z05s02", "carol"), occ("u81z10s05", "bob")])).toBe(31);
});
```

- [ ] **Step 3: Run the tests to see them fail**

Run: `npm test -- tests/layout.test.ts tests/map-view.test.ts`
Expected: the new tests FAIL (`f.name` undefined, `freeSeats` is not a function); the four old layout tests still pass.

- [ ] **Step 4: Write `scripts/layout-from-locatepeer.mjs` and regenerate the data**

Usage: `node scripts/layout-from-locatepeer.mjs <saved-page.html> > src/data/cluster-layout.json`.

It reads the page, splits it at each `<div class="floor"`, and for each of the four floors in page order (ids `GF`, `1F`, `2F`, `3F`) takes:
- `name`: the text of the `<h1>` up to the first `<`
- `image`: the `<img src>` with `/assets/` replaced by `/floors/`
- `width`, `height`: from the `viewBox` of the matching file in `public/floors/`
- `seat`: `{ w: width * 0.0342, h: height * 0.06 }`
- one seat per `<span style="position:absolute;…left:L%;top:T%">`: `host` is the inner `<div>`'s `title`, `x = L * width / 100`, `y = T * height / 100`, and `rotate` is the number in `transform:rotate(Ndeg)` when present

Hosts starting `u81z09` are written as `u81z10` (same seat number). Numbers are rounded to one decimal. The script exits with an error unless it found 4 floors and 32, 55, 29 and 33 seats. The output has one top-level key, `floors`.

- [ ] **Step 5: Update the types and helpers**

In `src/lib/types.ts` replace `Seat` and `Floor` with the definitions in Interfaces above. In `src/lib/view.ts` remove `defaultFloor` (and imports it alone used) and add `freeSeats`, built on `seatsWithOccupants`.

- [ ] **Step 6: Run the tests**

Run: `npm test`
Expected: all PASS.

- [ ] **Step 7: Commit**

```bash
git add public/floors scripts/layout-from-locatepeer.mjs src/data/cluster-layout.json src/lib/types.ts src/lib/view.ts tests/layout.test.ts tests/map-view.test.ts
git commit -m "feat: real floor drawings and seat positions for the cluster map"
```

---

### Task 2: Four floors on the map page

**Files:**
- Modify: `src/components/ClusterMap.tsx` (rewrite the render), `src/components/MapView.tsx:17` (class on `<main>`), `src/app/globals.css:83-94` (map styles), `vitest.config.ts` (compile JSX in tests, if needed)
- Test: `tests/cluster-map.test.ts` (new)

**Interfaces:**
- Consumes: `Floor`, `Seat` and `freeSeats` from Task 1; `FLOORS`, `countByFloor`, `unmapped`, `seatsWithOccupants`, `tileHue`, `CardStatus` as they are today.
- Produces: `ClusterMap` with the same props as today (`env`, `error`, `me`, `now`).

- [ ] **Step 1: Write the failing tests**

`tests/cluster-map.test.ts` renders the component to a string with `renderToStaticMarkup(createElement(ClusterMap, props))` from `react-dom/server`. If Vitest cannot compile the `.tsx` import, set the JSX option in `vitest.config.ts` to React's automatic runtime.

```ts
const occ = (host: string, login: string, photo: string | null = null) => ({ host, login, photo, since: "2026-12-08T01:00:00.000Z" });
const NOW = 1_800_000_000_000;
const html = (list: ReturnType<typeof occ>[] | null, me: { login: string; host: string | null } | null = null) =>
  renderToStaticMarkup(createElement(ClusterMap, {
    env: list && { data: list, fetchedAt: NOW - 5000, stale: false },
    error: null, me, now: NOW,
  }));

test("all four floors are drawn at once, each on its own picture, with no tabs", () => {
  const out = html([]);
  expect(out.match(/<svg/g)).toHaveLength(4);
  for (const file of ["182-181-180GF", "182-181-1801F", "190-191GF", "190-1911F"]) expect(out).toContain(`href="/floors/${file}.svg"`);
  for (const name of ["182/181/180, GF", "182/181/180, 1F", "190/191, GF", "190/191, 1F"]) expect(out).toContain(name);
  expect(out).not.toContain('role="tab"');
  expect(out.match(/class="seat"/g)).toHaveLength(149);
});

test("each floor heading counts people and free seats", () => {
  const out = html([occ("u82z05s02", "alice"), occ("u82z05s02", "carol"), occ("u81z08s01", "bob")]);
  expect(out).toContain("🙂 2 🪑 31"); // GF: two sessions on one seat
  expect(out).toContain("🙂 1 🪑 54"); // 1F
  expect(out).toContain("🙂 0 🪑 29");
  expect(out).toContain("🙂 0 🪑 33");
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
  expect(out).toContain("🙂 0 🪑 32");
});

test("before anything has loaded the floors and empty seats are still there", () => {
  const out = html(null);
  expect(out.match(/<svg/g)).toHaveLength(4);
  expect(out.match(/class="seat"/g)).toHaveLength(149);
  expect(out).toContain("🙂 0 🪑 55");
  expect(out).not.toContain("in clusters now");
});

test("the floor plans are credited", () => {
  expect(html([])).toContain("Floor plans from locatepeer.vercel.app");
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/cluster-map.test.ts`
Expected: FAIL (one `<svg>` instead of four, or a type error on `floor.walls`). If the failure is a JSX compile error, fix `vitest.config.ts` first and run again.

- [ ] **Step 3: Rewrite `ClusterMap`**

Remove the tab state, the `useEffect`, the walls and the labels. Decisions the tests do not fix:
- Top line: `{n} in clusters now · updated {s}s ago`, only when `env` is loaded and not stale (as today).
- A `<div className="floors">` holding one `<section className="floor-card">` per floor: a heading with the name, then the two counts in a `<span>` whose `title` is `Total {seats} seats; {taken} occupied; {free} available`; then `<svg viewBox="0 0 {width} {height}" className="floor" role="img" aria-label="Cluster map, {name}">`.
- Inside the SVG: `<image href={floor.image} width height />` first, then the seats.
- People count is `countByFloor(occupants)[floor.id]`; free is `freeSeats(floor, occupants)`.
- Empty seat: `<rect className="seat">` with `rx` = 22% of the seat's width.
- Taken seat, inside `<a href="/u/{login}">`: `<title>`, the coloured tile `<rect className="seat taken">` (colour from `tileHue`, as today), the initials `<text className="seat-initials">`, then the photo `<image>` clipped to the same rounded shape, then `<rect className="seat-mine">` when it is mine. Use one `<clipPath clipPathUnits="objectBoundingBox">` per floor for the rounding.
- Tilt: `transform="rotate({deg} {cx} {cy})"` on the seat's group, `cx`/`cy` the seat's centre.
- Write each piece of text the tests check as a single template string, so React does not split it with comment markers.
- Under the grid: the "Not on map" line (as today), a muted credit line `Floor plans from <a href="https://locatepeer.vercel.app/">locatepeer.vercel.app</a>`, then `CardStatus`.

- [ ] **Step 4: Update the styles**

In `src/app/globals.css`, in the "Cluster map" block:
- Remove `.wall` and `.room`. Keep `.tabs` and `.tab` (the projects card uses them).
- `.floors`: a grid, two equal columns, 16px gap; one column at `max-width: 900px`.
- `.map-page` (added to `<main>` in `MapView.tsx` next to `stack`): `max-width: 1500px`.
- `.seat`: fill `silver` at 0.9 opacity, no theme variable, no outline. `.seat-initials`: 13px. `.seat-mine`: 4px stroke in `var(--accent)`.
- The floor heading: normal text colour, about 16px, bold, counts beside it in smaller muted text; it must wrap rather than overflow.

- [ ] **Step 5: Run everything**

Run: `npm test && npm run typecheck && npm run lint && npm run build`
Expected: all pass, no warnings about `ClusterMap`.

- [ ] **Step 6: Check the six renamed seats against live data, if credentials are set**

Run the live smoke test (`npx vitest run --config vitest.live.config.ts`) when `.env` has `FT_UID` and `FT_SECRET`. If it reports an off-map host starting `u81z09`, 42 uses locatepeer's names: change the rename in the script, regenerate, update the two tests that name `u81z10`, and say so in the commit message. If it cannot run, leave the names and report that this was not checked.

- [ ] **Step 7: Look at the page**

Run `npm run dev`, sign in, open `/map`. Confirm by eye, and report each: seats sit on the floor, not on walls, on all four floors; tilted seats follow the slanted wing; two columns on a wide window and one at 400px wide with no sideways scrolling; headings readable in both light and dark themes; your own seat is ringed when you are logged in at a cluster. Signing in needs the owner's 42 account: if you cannot sign in, say so and ask the owner to check.

- [ ] **Step 8: Commit**

```bash
git add src/components/ClusterMap.tsx src/components/MapView.tsx src/app/globals.css tests/cluster-map.test.ts vitest.config.ts
git commit -m "feat: cluster map shows all four floors on their real floor plans"
```
