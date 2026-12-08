# Event Details Pop-up Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clicking an item's name in the dashboard's Upcoming list opens a pop-up over the page with that event's or exam's full details.

**Architecture:** `toUpcoming` keeps three more fields that 42 already sends (description, kind, exam projects). Pure helpers format the time range, length and people line. A new `EventDetails` component wraps the browser's `<dialog>`; `Upcoming` holds which item is open and passes it the same Register button the row uses.

**Tech Stack:** Next.js 15, React 19, TypeScript, plain CSS in `src/app/globals.css`, Vitest (node environment, components rendered with `renderToStaticMarkup`).

**Spec:** `docs/superpowers/specs/2026-12-08-event-details-popup-design.md`

## Global Constraints

- No new requests to 42 and no new npm dependencies.
- Text from 42 is shown as plain text, never as HTML.
- No new browser window or tab for the details; the only new-tab link is "Open on intra" (`https://profile.intra.42.fr/events/<id>`, events only).
- The row's Register / Unregister button works as today and does not open the pop-up.
- All times shown in Kuala Lumpur time, using the helpers in `src/lib/time.ts`.
- A dev server runs from this folder: do not run `npm run build`. Verify with `npm test`, `npm run typecheck`, `npm run lint`.
- Three files hold an uncommitted seat fix (`scripts/layout-from-locatepeer.mjs`, `src/data/cluster-layout.json`, `tests/layout.test.ts`): never stage them. Commit with explicit file lists.
- Comments and UI text in plain words.

## Review Focus

1. **A description containing `<`, `&` or markup.** Shown as written, not run. Pinned in Task 2.
2. **An item that vanishes on refresh while its pop-up is open.** The pop-up closes instead of showing stale or empty content. Pinned in Task 1 (`openItem`).
3. **An end time at or before the start (bad data).** No negative length; only the start is shown. Pinned in Task 1.
4. **An event with no description, or an exam with no projects.** The block is left out, no empty heading. Pinned in Task 2.
5. **A long description on a phone.** The pop-up scrolls inside and fits the screen. Checked by eye in Task 2, Step 6.

---

### Task 1: Details in the data, and the text helpers

**Files:**
- Modify: `src/lib/types.ts` (`UpcomingItem`), `src/lib/ft/trim.ts` (`RawEvent`, `toUpcoming`), `src/lib/time.ts`, `src/lib/view.ts`
- Modify: `tests/fixtures/events.json`, `tests/fixtures/exams.json`
- Test: `tests/trim.test.ts`, `tests/time.test.ts`, `tests/upcoming-view.test.ts`, and any other test that builds an `UpcomingItem` or compares `/api/upcoming` output (`tests/routes-read.test.ts`)

**Interfaces (produced):**
```ts
// types.ts — added to UpcomingItem
description: string | null; // events only; trimmed, "\r\n" → "\n", empty → null
eventKind: string | null;   // events only: 42's "kind"
projects: string[];         // exams only: project names, in 42's order, no repeats

// time.ts
formatRange(beginIso: string, endIso: string): string;
// view.ts
peopleLine(item: Pick<UpcomingItem, "subscribers" | "maxPeople">): string;
kindLabel(eventKind: string | null): string | null;
openItem(items: UpcomingItem[], key: string | null): UpcomingItem | null; // key is `${kind}-${id}`
```

- [ ] **Step 1: Extend the fixtures**

`tests/fixtures/events.json`: add to the one event `"description": "Join us as we host our last townhall of the year! \r\n\r\nDon't miss out!"` and `"kind": "conference"`.
`tests/fixtures/exams.json`: add to the one exam `"projects": [{ "id": 1320, "name": "Exam Rank 02" }, { "id": 1321, "name": "Exam Rank 03" }, { "id": 1320, "name": "Exam Rank 02" }]`.

- [ ] **Step 2: Write the failing tests**

`tests/trim.test.ts` — update the existing `toUpcoming` expectation so the exam ends with `description: null, eventKind: null, projects: ["Exam Rank 02", "Exam Rank 03"]` and the event with `description: "Join us as we host our last townhall of the year! \n\nDon't miss out!", eventKind: "conference", projects: []`. Add:

```ts
test("toUpcoming: missing or blank details become null and an empty list", () => {
  const [e] = toUpcoming([{ id: 1, name: "x", begin_at: "2026-12-11T09:45:00.000Z", end_at: "2026-12-11T11:00:00.000Z", description: "  \r\n ", kind: "" }], []);
  expect([e.description, e.eventKind, e.projects]).toEqual([null, null, []]);
});
```

`tests/time.test.ts`:

```ts
test("formatRange: same day, another day, and bad data", () => {
  expect(formatRange("2026-12-11T09:45:00.000Z", "2026-12-11T11:00:00.000Z")).toBe("Fri 11 Dec, 17:45 – 19:00 (1 h 15 min)");
  expect(formatRange("2026-12-10T06:30:00.000Z", "2026-12-10T09:30:00.000Z")).toBe("Thu 10 Dec, 14:30 – 17:30 (3 h)");
  expect(formatRange("2026-12-11T09:45:00.000Z", "2026-12-11T10:30:00.000Z")).toBe("Fri 11 Dec, 17:45 – 18:30 (45 min)");
  expect(formatRange("2026-12-11T14:00:00.000Z", "2026-12-11T18:30:00.000Z")).toBe("Fri 11 Dec 22:00 – Sat 12 Dec 02:30 (4 h 30 min)");
  expect(formatRange("2026-12-11T09:45:00.000Z", "2026-12-11T09:45:00.000Z")).toBe("Fri 11 Dec, 17:45");
  expect(formatRange("2026-12-11T09:45:00.000Z", "2026-12-11T08:00:00.000Z")).toBe("Fri 11 Dec, 17:45");
});
```

`tests/upcoming-view.test.ts` — give the local `item()` helper the three new fields (`description: null, eventKind: null, projects: []`) and add:

```ts
test("peopleLine", () => {
  expect(peopleLine({ subscribers: 69, maxPeople: null })).toBe("69 registered · no limit");
  expect(peopleLine({ subscribers: 12, maxPeople: 30 })).toBe("12 of 30 places taken");
  expect(peopleLine({ subscribers: 0, maxPeople: 0 })).toBe("0 registered · no limit");
});

test("kindLabel says something only when the kind adds to 'event'", () => {
  expect(kindLabel(null)).toBeNull();
  expect(kindLabel("event")).toBeNull();
  expect(kindLabel("conference")).toBe("Conference");
  expect(kindLabel("meet_up")).toBe("Meet up");
});

test("openItem finds the open item by kind and id, and gives null once it has left the list", () => {
  const list = [item(1, "exam", "2026-12-08T06:30:00.000Z"), item(1, "event", "2026-12-08T06:30:00.000Z")];
  expect(openItem(list, "event-1")?.kind).toBe("event");
  expect(openItem(list, "exam-1")?.kind).toBe("exam");
  expect(openItem(list, "event-2")).toBeNull();
  expect(openItem(list, null)).toBeNull();
});
```

- [ ] **Step 3: Run to see them fail**

Run: `npm test -- tests/trim.test.ts tests/time.test.ts tests/upcoming-view.test.ts`
Expected: FAIL (`formatRange`, `peopleLine`, `kindLabel`, `openItem` not exported; `toUpcoming` output lacks the new fields).

- [ ] **Step 4: Implement**

- `types.ts`: add the three fields to `UpcomingItem`.
- `trim.ts`: `RawEvent` gains `description?: string | null; kind?: string | null; projects?: { name: string }[]`. In `toUpcoming`, events take `description` and `eventKind`; exams take `projects`; the other kind gets `null` / `[]`.
- `time.ts`: `formatRange`, built on the existing `dayFmt` / `timeFmt` and KL day number. Same KL day → `"<day>, <start> – <end> (<length>)"`; different day → `"<day> <start> – <day> <end> (<length>)"`; end not after start → `"<day>, <start>"`. Length: `"45 min"`, `"3 h"`, `"1 h 15 min"`.
- `view.ts`: `peopleLine` (a limit of `null` or `0` means no limit), `kindLabel` (underscores → spaces, first letter upper case), `openItem`.

- [ ] **Step 5: Run everything**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass. Fix any other test that builds an `UpcomingItem` or compares route output.

- [ ] **Step 6: Commit**

```bash
git add src/lib/types.ts src/lib/ft/trim.ts src/lib/time.ts src/lib/view.ts tests/fixtures/events.json tests/fixtures/exams.json tests/trim.test.ts tests/time.test.ts tests/upcoming-view.test.ts
# plus any other test file Step 5 made you touch — never the three seat-fix files
git commit -m "feat: keep event descriptions, kinds and exam projects; helpers for the details text"
```

---

### Task 2: The pop-up

**Files:**
- Create: `src/components/EventDetails.tsx`
- Modify: `src/components/Upcoming.tsx`, `src/app/globals.css` (the "Upcoming" block)
- Test: `tests/event-details.test.ts` (new)

**Interfaces:**
- Consumes: Task 1's fields and helpers; `formatWhen` is not used inside the pop-up.
- Produces:
```ts
export function EventDetails(props: {
  item: UpcomingItem | null;   // null → nothing rendered
  registered: boolean;
  error?: string;              // a failed register / unregister for this item
  actions?: React.ReactNode;   // the same Register / Unregister control the row shows
  onClose: () => void;
}): React.ReactElement | null;
```

- [ ] **Step 1: Write the failing tests**

`tests/event-details.test.ts`, rendering with `renderToStaticMarkup(createElement(EventDetails, props))`:

```ts
const event: UpcomingItem = { kind: "event", id: 46174, name: "2026 Wrapped Townhall", location: "42KL Lobby", beginAt: "2026-12-11T09:45:00.000Z", endAt: "2026-12-11T11:00:00.000Z", subscribers: 69, maxPeople: null, description: "Join us!\n\nBring <b>snacks</b> & friends.", eventKind: "conference", projects: [] };
const exam: UpcomingItem = { kind: "exam", id: 32944, name: "Cadet Ranking Exam", location: "181-GF", beginAt: "2026-12-10T06:30:00.000Z", endAt: "2026-12-10T09:30:00.000Z", subscribers: 0, maxPeople: null, description: null, eventKind: null, projects: ["Exam Rank 02", "Exam Rank 03"] };
const html = (props: Partial<Parameters<typeof EventDetails>[0]>) => renderToStaticMarkup(createElement(EventDetails, { item: event, registered: false, onClose: () => {}, ...props }));

test("nothing is rendered when no item is open", () => {
  expect(html({ item: null })).toBe("");
});

test("an event shows its name, time range, place, people, type and description", () => {
  const out = html({});
  expect(out).toContain("<dialog");
  expect(out).toContain("2026 Wrapped Townhall");
  expect(out).toContain("Fri 11 Dec, 17:45 – 19:00 (1 h 15 min)");
  expect(out).toContain("42KL Lobby");
  expect(out).toContain("69 registered · no limit");
  expect(out).toContain("Conference");
  expect(out).toContain('href="https://profile.intra.42.fr/events/46174"');
  expect(out).toContain('target="_blank"');
});

test("the description is shown as written, not run as HTML", () => {
  const out = html({});
  expect(out).toContain("Bring &lt;b&gt;snacks&lt;/b&gt; &amp; friends.");
  expect(out).not.toContain("<b>snacks</b>");
});

test("an exam lists its projects and has no intra link or description block", () => {
  const out = html({ item: exam });
  expect(out).toContain("Projects: Exam Rank 02, Exam Rank 03");
  expect(out).toContain("Thu 10 Dec, 14:30 – 17:30 (3 h)");
  expect(out).not.toContain("profile.intra.42.fr/events");
  expect(out).not.toContain('class="details-text"');
});

test("blocks with nothing to say are left out", () => {
  const out = html({ item: { ...event, description: null, eventKind: "event", location: null } });
  expect(out).not.toContain('class="details-text"');
  expect(out).not.toContain("Projects:");
  expect(out).not.toContain("Conference");
});

test("registered mark, the passed-in actions and an error all appear", () => {
  const out = html({ registered: true, error: "42 refused this action.", actions: createElement("button", null, "Unregister") });
  expect(out).toContain("✓ Registered");
  expect(out).toContain("<button>Unregister</button>");
  expect(out).toContain("42 refused this action.");
  expect(html({})).not.toContain("✓ Registered");
});

test("it can be closed with a labelled button", () => {
  expect(html({})).toContain('aria-label="Close"');
});
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/event-details.test.ts`
Expected: FAIL (module `@/components/EventDetails` not found).

- [ ] **Step 3: Write `EventDetails`**

A client component around `<dialog className="details">`:
- When `item` goes from null to set, call `showModal()` in an effect (guard with `dialog.open`); the dialog's `close` event (Esc, or our own `close()`) calls `onClose`; a click whose target is the dialog element itself (the dimmed area) closes it.
- Content order: header (tag as in the row, name as a heading with an id the dialog is `aria-labelledby`, close button `aria-label="Close"`); time line from `formatRange`; location; people line from `peopleLine` with `✓ Registered` beside it when registered; type from `kindLabel`; description in `<p className="details-text">`; `Projects: a, b` when the list is not empty; error in `.error`; footer with `actions` and, for events, `Open on intra ↗` (`target="_blank" rel="noreferrer"`).
- Write each tested text as one template string.

- [ ] **Step 4: Wire it into `Upcoming`**

- State `openKey: string | null`; the open item is `openItem(env?.data ?? [], openKey)`.
- In the row, the name becomes `<button type="button" className="event-name">` that sets `openKey`; the location stays plain text after it.
- Move the row's Register / Unregister / "Unregister on intra" control into one local function `action(item, registered)` and use it in both the row and the pop-up's `actions`, so the confirm questions and rules stay in one place.
- Render one `<EventDetails>` after the list with `item`, `registered` (via `isRegistered` with the same overrides), `error={rowError[item.id]}`, `actions`, and `onClose={() => setOpenKey(null)}`.

- [ ] **Step 5: Styles**

In the "Upcoming" block of `globals.css`:
- `.event-name`: looks like the text it replaces (no border, no padding, inherits font and colour, left-aligned, wraps), underlined on hover and on keyboard focus.
- `dialog.details`: card colours from the theme variables, `border-radius: 10px`, `padding: 16px`, `width: min(520px, calc(100vw - 24px))`, `max-height: calc(100vh - 24px)`, `overflow: auto`; `::backdrop` a translucent dark.
- `.details-text`: `white-space: pre-wrap; overflow-wrap: anywhere`.
- Header and footer rows as flex with space between.

- [ ] **Step 6: Run everything and look**

Run: `npm test && npm run typecheck && npm run lint` — all pass.
Then on the running dev server (`http://localhost:3000/`, needs the owner signed in): click an event name and an exam name; check Esc, the Close button and a click outside all close it; Register from inside the pop-up; a phone-width window; dark theme. If you cannot sign in, say so and list these for the owner.

- [ ] **Step 7: Commit**

```bash
git add src/components/EventDetails.tsx src/components/Upcoming.tsx src/app/globals.css tests/event-details.test.ts
git commit -m "feat: click an upcoming item to see its full details in a pop-up"
```
