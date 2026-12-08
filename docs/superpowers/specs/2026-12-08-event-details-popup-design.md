# Event details pop-up

Date: 2026-12-08. Size: a small change (the Upcoming card, the data it receives, one new component).

## Intent

On the dashboard's Upcoming list each event or exam is one line: time, name, place. The owner
wants to click an item and read its full details without leaving the page or going to intra.

## Goals

- Clicking an item's name opens a pop-up over the page with everything 42 says about it.
- The pop-up closes with its Close button, the Esc key, or a click outside it.
- No new requests to 42: the details already arrive with the list and are thrown away today.

## Not changing

- The list itself stays one slim line per item.
- Register / Unregister on the row works as today and does not open the pop-up.
- The 10-minute refresh, the "Registered" marks, the exam rule (unregister only on intra).

## Would count as a failure

- A new browser window or tab, or a move to another page.
- A pop-up that cannot be closed from the keyboard, or that overflows a phone screen.
- Text from 42 being run as HTML (descriptions are shown as plain text).

## Approaches

1. **Pop-up over the page (picked by the owner).** Built on the browser's own `<dialog>`, which
   gives Esc-to-close, focus handling and the dimmed background for free.
2. **Details opening under the row.** Proposed first; the owner preferred a pop-up.
3. **A page per event (`/events/123`).** Rejected: leaves the dashboard for a few lines of text.

## Design

**Data.** `toUpcoming` keeps three more fields per item, and `UpcomingItem` gains them:

| Field | From 42 | Events | Exams |
|---|---|---|---|
| `description: string \| null` | `description` | yes | always null |
| `eventKind: string \| null` | `kind` (`event`, `conference`, `workshop`, …) | yes | always null |
| `projects: string[]` | `projects[].name` | always empty | e.g. `Exam Rank 02` … |

Empty or missing values become `null` / `[]`. `/api/upcoming` returns them as part of each item.

**Opening.** The item's name in the row becomes a button that looks like the text it is today
(underlined on hover). Clicking it opens the pop-up for that item. The time, tag, place,
"Registered" mark and Register button are not part of the click target.

**What the pop-up shows**, top to bottom:

```
┌────────────────────────────────────────────────────┐
│ [Event]  2026 Wrapped Townhall                  ✕  │
│                                                    │
│ Fri 11 Dec, 17:45 – 19:00 (1 h 15 min)             │
│ 42KL Lobby                                         │
│ 69 registered · no limit        ✓ Registered       │
│                                                    │
│ Join us as we host our last townhall of the year!  │
│                                                    │
│ Don't miss out on some announcements & information!│
│                                                    │
│ [Unregister]                      Open on intra ↗  │
└────────────────────────────────────────────────────┘
```

- Heading: the Event / Exam tag and the name.
- When: day, start – end in Kuala Lumpur time, and the length. If it ends on another day, both
  days are shown.
- Where: the location, when there is one.
- People: `N registered · no limit`, or `N of M places taken` when 42 gives a limit.
- Type: shown only when it says more than "event" (for example "Conference").
- Description: plain text with its line breaks kept. Missing → the block is left out.
- Exams: "Projects: Exam Rank 02, Exam Rank 03, …" in place of a description.
- Actions: the same Register / Unregister button as the row (same confirm questions, same
  "Unregister on intra" link for a registered exam), and for events an "Open on intra" link to
  `https://profile.intra.42.fr/events/<id>` in a new tab. Errors from registering show inside
  the pop-up as well as on the row.

**Behaviour.** One pop-up at a time. It stays open through a refresh and shows the fresh data;
if the item is gone from the list after a refresh, it closes. On a phone it takes the screen's
width minus a small margin and scrolls inside when the text is long.

## Left to the builder

- Component and file names; the exact wording of the length ("1 h 15 min").
- Styling of the pop-up within the page's existing light and dark colours.
- Tests: the new fields in `toUpcoming` (present, missing, exam), the time-range and length
  text, the people line, and the rendered pop-up for an event and an exam.

## Builder's calls (not asked of the owner)

- "Pop-up" is read as a box over the page, not a new browser window.
- The Register button is repeated inside the pop-up so the owner need not close it to act.
- Links inside a description are not made clickable; the text is shown as written.
