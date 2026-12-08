# Cluster map with real floor plans

Date: 2026-12-08. Size: a small change (one page, one data file, four pictures).

## Intent

The owner wants the cluster map page (`/map`) to look like the map at
`https://locatepeer.vercel.app/`: the real floor plans of 42KL in green, with all four floors
visible at once. Today the page shows one floor at a time behind tabs, with seats on a blank
background and a few plain bars standing in for walls.

## Goals

- Each floor is drawn on its real floor plan (outline, slanted wing, toilets, stairs, rooms).
- All four floors are on screen together: two by two on a wide screen, one column on a phone.
- Seats sit exactly where they do on locatepeer, including the tilted ones.
- Each floor has a heading with its name and two counts: people there now, and free seats.

## Not changing

- Taken seats show the student's photo (initials on a coloured tile when there is no photo).
- The signed-in person's own seat has a ring. Clicking a taken seat opens that profile.
- "Not on map: login @ host" under the map, the total and "updated Ns ago", the 30-second refresh.
- No new requests to 42. `/api/locations` and `/api/me` are untouched.
- The dashboard's "Open cluster map" card.

## Would count as a failure

- Seats that land on walls or outside the building.
- Sideways scrolling on a phone.
- A seat that exists today disappearing from the map.

## Approaches

1. **One scalable picture per floor: their drawing underneath, our seats on top (picked).**
   Seat positions are converted once from locatepeer's percentages into the drawing's own units.
   Keeps the photo, ring and click-to-profile code. Picked for that reason.
2. **Their drawings under our current seat positions.** Rejected: our positions use a different
   500×300 grid, so the seats would not line up with the walls.
3. **Copy locatepeer's method** (a picture with loose HTML boxes placed over it by percentage).
   Looks the same, but the existing seat drawing code would be thrown away for no gain.

The owner chose all four floors at once over keeping the tabs.

## Design

**Pictures.** The four drawings go into the project as static files, unchanged:

| Shown as | File | Drawing size | Seats | Today's id |
|---|---|---|---|---|
| 182/181/180, GF | `182-181-180GF.svg` | 1055 × 567 | 32 | GF |
| 182/181/180, 1F | `182-181-1801F.svg` | 1056 × 524 | 55 | 1F |
| 190/191, GF | `190-191GF.svg` | 1056 × 565 | 29 | 2F |
| 190/191, 1F | `190-1911F.svg` | 1056 × 531 | 33 | 3F |

Source: `https://locatepeer.vercel.app/assets/<file>`. Copies are in the session scratchpad
(`locatepeer/`), together with the page (`index.html`) that holds the seat positions.

**Seat data.** `src/data/cluster-layout.json` is regenerated from that page. Per floor: id, the
name shown, the picture, the drawing's width and height, and the seats. Per seat: host, x, y and
an optional tilt in degrees. Conversion, with W and H the drawing's size:

- x = left% × W / 100, y = top% × H / 100
- every seat is 3.42% of W wide and 6% of H tall, with rounded corners
- a tilted seat (40° or 45° on locatepeer) turns around its own centre

The `walls` and `labels` fields go away; the drawing replaces them.

**One naming difference.** On 182/181/180, 1F, locatepeer calls six seats `u81z09s01`–`s06`.
Our current file calls the same six `u81z10s01`–`s06`, and our file was checked against 2000
real sessions. Keep our names with locatepeer's positions. The builder confirms against live
data if any of those seats is in use; if 42 reports `u81z09`, switch.

**Page.** `ClusterMap` draws four floors instead of one. Each floor is a heading
(`182/181/180, 1F  🙂 3  🪑 52`, free = seats minus taken seats) above one SVG whose box is the
drawing's size: the drawing as its background, then the seats. The floor tabs and the
"open on my floor" behaviour are removed, since every floor is visible. A credit line under the
map reads "Floor plans from locatepeer.vercel.app".

**Colours (builder's call, not the owner's request).** The page keeps its own light and dark
background. The drawings stay light green in both. Empty seats are light grey as on locatepeer.

**Layout.** Two columns when the window is wide enough for each floor to stay readable,
otherwise one. The map page may use more of the window's width than the dashboard does.

## Left to the builder

- Where the pictures live (`public/` is the obvious place) and the breakpoint for two columns.
- Whether the internal floor ids stay `GF/1F/2F/3F` or are renamed; only the shown names matter.
- Corner radius, seat outline and ring thickness at the new, larger seat size.
- Tests: all 149 hosts still present and unique, every seat inside its drawing, counts per floor,
  and the existing map view tests updated for four floors.

## Open point for the owner

The drawings are someone else's work and their page names no author or licence. The credit line
is the default; the owner should ask the author if the page is ever made public.
