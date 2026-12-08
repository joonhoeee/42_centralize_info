# Quick links on the dashboard

Date: 2026-12-08. Size: a small change (one new component, one list, a few styles).

## Intent

The owner wants a few quick links on the left of the dashboard: one to intra and some to daily
games. They are plain shortcuts: each opens the site in a new browser tab.

## Goals

- A column of buttons on the left of the dashboard.
- First: **Intra**. Then, under a small "Games" heading: **Wordle**, **Krillion**, **Contexto**.
- Each opens in a new tab and leaves the dashboard open.
- Adding or removing a link later is a one-line change.

| Button | Address |
|---|---|
| Intra | `https://profile.intra.42.fr/` |
| Wordle | `https://www.nytimes.com/games/wordle/index.html` |
| Krillion | `https://krillion.io/` |
| Contexto | `https://contexto.me/en/` |

The Krillion and Contexto addresses are the owner's. Intra and Wordle are the builder's.

## Non-goals

- Playing any game inside the dashboard, or showing scores or streaks from them.
- Letting each signed-in person edit their own list.
- Links on the map, profile or sign-in pages.

## Would count as a failure

- A link that replaces the dashboard instead of opening a new tab.
- The cards getting narrower on a normal laptop screen to make room.
- Sideways scrolling on a phone.

## Approaches

1. **A left column beside the dashboard cards (picked).** What the owner asked for. One sensible
   way to do it, so no choice was put to the owner.
2. **Links in the top header, beside "Sign out".** Less work, but not "at the left", and the
   header gets crowded on a phone.
3. **A links card inside the grid.** Rejected: it would sit among the data cards and push the
   map and projects down.

## Design

**The list.** One small file holds the links in order, each with a label, an address and a
group (`main` or `games`). The component draws whatever is in it.

**The column.** A new `QuickLinks` component, rendered on the dashboard page only, to the left
of the existing cards:

```
┌────────────┬──────────────────────────┬──────────────────────────┐
│ Intra ↗    │ Me                       │ Upcoming                 │
│            │                          │                          │
│ GAMES      ├──────────────────────────┴──────────────────────────┤
│ Wordle ↗   │ Find a student                                      │
│ Krillion ↗ ├─────────────────────────────────────────────────────┤
│ Contexto ↗ │ Cluster map                                         │
└────────────┴─────────────────────────────────────────────────────┘
```

- The column is about 150px wide. The dashboard page grows wider by that much (plus the gap),
  so the cards keep the width they have today.
- It stays in view while the page scrolls.
- Buttons look like the page's other outlined buttons, full width of the column, label on the
  left and a small ↗ on the right. Each is a real link with `target="_blank"` and
  `rel="noopener noreferrer"`, so the opened site cannot reach back into the dashboard.
- "Games" is a small heading in the style of the card headings.

**Narrow screens.** Below about 1024px there is no room at the left: the links become one row
under the header that wraps onto more lines if needed, with the "Games" heading dropped.

## Left to the builder

- File and class names, exact widths and the breakpoint.
- Tests: the list has the four links with these addresses in this order; the rendered column
  has each as a new-tab link with the safe `rel`; the Games heading sits between Intra and
  Wordle.

## Builder's calls (not asked of the owner)

- Dashboard only, not the map or profile pages.
- Text buttons with an arrow, no game logos (those belong to the games' owners).
- The Intra button goes to the intra home page, `profile.intra.42.fr`.
