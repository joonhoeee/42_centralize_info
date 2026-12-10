# Projects page — design

Date: 2026-12-10 · Status: draft for approval

## Intent

A **Projects** tab in the top bar, between Dashboard and Cluster map, opening `/projects`. It shows the signed-in student's current cursus as a **rank roadmap**: where they are, what they've done, what they can start, and what is still locked. The page is also where they *act* on projects — register, give up, retry, set as finished, book a defense — so they don't have to bounce to intra for routine steps.

## Goals

- See the whole 42cursus at a glance: ranks 00–06, each project's state, current rank highlighted, overall progress.
- Act on a project from the page: **Register** (available), **Give up** (in progress), **Retry** (failed / retriable), **Set as finished** (in progress), **Book a defense** (finished, waiting for evaluations).
- Correct "not yet": locked projects are visibly locked and say what unlocks them; they never show a Register button.
- Works at phone width.

## Non-goals

- Not a replacement for intra's subject pages, team invitations, or evaluation flow beyond the actions above.
- No full roadmap for cursuses other than 42cursus (those get a plain list).
- No editing of the rank map from the UI.

## Anti-goals (would make it a failure even if it works)

- A Register button on a project the student can't actually take.
- An action that silently fails or does something different on intra than the button says.
- Giving up or finishing a project by accident (no confirm).
- Booking defenses in a way 42 KL forbids for third-party tools.

## Constraints

- **42 API access.** Sign-in currently asks for `public profile`. Project actions need the `projects` scope (everyone re-consents once). It is **not yet known** which actions 42 lets a community app perform; the user will test this before build. `docs/42-api-reference.md`: eval `slots` are 403 with the app token and need the student's own token.
- **Fallback rule:** any action 42 doesn't allow becomes an **"Open on intra ↗"** link to that project's intra page instead of a button. The page must work fully with *all* actions as links.
- **No ranks in the API.** 42 doesn't expose ranks or unlock rules, hence the hybrid below.
- Follow existing app patterns: `SiteNav` `PAGES` list, `src/lib/ft` client + `cached()`, `act-as-user.ts` for actions as the student, `requireSession` + redirect to `/signin`, server-side validation.
- Do not run `npm run build` while `next dev` runs.

## Approaches considered

1. **Own rank map** — a hand-written file lists every rank and project with details. Exact, but all details (team size, hours) are hand-kept and go stale.
2. **42 API only** — list KL's projects for the cursus from `project_sessions`. Zero upkeep, but no ranks and no way to tell "locked" from "available" (breaks the anti-goal).
3. **Hybrid — chosen.** The API supplies the project list and details; a small in-app map supplies only *rank number* and *pick-one groups*. Unmapped projects land in an **Other** row so nothing disappears when 42 changes the curriculum. Chosen for correct unlock rules with minimal upkeep.

## Design

### Data

- **Student progress:** the user's `projects_users` (status, final_mark, validated?, marked_at, retriable_at, occurrence, team) and `cursus_users` (level, blackholed_at) — already fetched for the dashboard (`src/lib/profile.ts`, `src/lib/ft/trim.ts`).
- **Catalogue:** KL's `project_sessions` for cursus 21 (name, slug, solo / max team size, estimated time), cached for a day like other catalogue data.
- **Rank map** (new, ~30 lines, e.g. `src/lib/projects/ranks.ts`): for 42cursus, rank 0–6 → list of entries, each entry either one project slug or a pick-one group of slugs (e.g. so_long / FdF / fract-ol), plus the rank's exam. Matched to the catalogue by **slug**.
- **State of each project** (pure function, unit-tested): `passed`, `failed`, `in_progress`, `waiting_for_defense` (finished by the team, evaluations pending), `available`, `locked`. A rank is **unlocked** when every entry of the previous rank is passed (a pick-one group counts as passed when any member is). Projects of unlocked ranks with no attempt are `available`; failed ones are retriable once `retriable_at` has passed.

### Page (`/projects`) — layout B, as mocked up

- Header: cursus name, level, current rank, "N of M projects passed", progress bar.
- One row per rank (Rank 00 … Rank 06): rank label + project chips. Current rank highlighted; locked ranks faded. Pick-one groups read as one grouped set of chips. Then an **Other** row for unmapped catalogue projects, if any.
- Chip colours: passed (teal), failed (red), in progress (orange), waiting for defense (orange, dotted), can register (dashed blue), not yet (faded). State is also in the chip text/label, not colour alone.
- Clicking a chip opens a **panel** under its rank row (on phones: a bottom sheet):

| State | Shows | Actions |
|---|---|---|
| available | team size, estimated hours, "1 of 3 to choose" for groups | Register · Subject ↗ |
| in progress | since date, team, days to blackhole | Set as finished · Give up |
| waiting for defense | when set as finished, defenses booked / needed, booked times | Book a defense |
| failed | mark, marked date, retry date if not yet | Retry (when retriable) |
| passed | mark, date | Open on intra ↗ |
| locked | "Opens when you finish Rank N" | none |

- Exams on the roadmap link to the dashboard's existing exam registration (Upcoming) rather than a new flow.
- **Give up** and **Set as finished** ask for confirmation in the panel, saying what happens on intra.
- Phone: the current rank opens first, other ranks fold away ("Rank 03 ▸", "Done: Rank 00–01 ▸").
- Other cursuses the student has: a plain list in the same chip colours, no ranks.

### Actions

- Each action is a POST route under `/api/projects/...` using `actAsUser` (session check, the student's own token, cache invalidation so the chip updates at once), with confirm on the client for Give up / Set as finished.
- Which 42 endpoint each uses is **decided by the user's test** — until then every action renders as "Open on intra ↗".
- Errors from 42 are shown in the panel in plain words; nothing is retried automatically.

### Nav

- `SiteNav` `PAGES`: Dashboard, **Projects**, Cluster map, Leaderboard.

## Left to the builder

- Exact rank map contents for 42 KL's current Common Core (confirm with intra's holy graph); whether `project_data` holy-graph coordinates can cross-check the map.
- The intra URLs for "Open on intra ↗" and "Subject ↗".
- How "waiting for defense" and defenses booked/needed are read (team status + `scale_teams` as corrected).
- Visual polish in the app's existing style (the designer's call).

## My calls (not discussed — please check)

- The blackhole countdown on in-progress projects.
- Pick-one groups shown as grouped chips; an "Other" row for unmapped projects.
- Exams link to the existing exam registration instead of a new action.
- Plain list (no roadmap) for non-42cursus cursuses.
- A rank unlocks only when *all* entries of the previous rank are passed.
