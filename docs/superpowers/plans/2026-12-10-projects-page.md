# Projects Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/projects` page, linked from a new "Projects" nav tab, showing the signed-in student's 42cursus as a rank roadmap with a per-project panel whose actions are "Open on intra ↗" links.

**Architecture:** A pure roadmap module (`src/lib/projects/`) turns the 42 API catalogue + the student's `projects_users` + a small in-app rank map into a `Roadmap`. A GET route serves it in the app's usual `Envelope`. A client view renders rank rows, chips and the panel. Real write actions (register, give up, retry, set as finished, book a defense) are **out of this plan**: they wait for the user's scope test and get their own plan; until then every action is a link to intra, as the spec says.

**Tech Stack:** Next.js 15 App Router, React, TypeScript, vitest (`renderToStaticMarkup` for views), existing `src/lib/ft` client and `cached()`.

**Spec:** `docs/superpowers/specs/2026-12-10-projects-page-design.md`

## Global Constraints

- Nav order: Dashboard, Projects, Cluster map, Leaderboard.
- A project the student can't take never shows a Register action; locked panels show "Opens when you finish Rank N" and no actions.
- Chip state is in text as well as colour (no colour-only meaning).
- Unmapped catalogue projects go in an **Other** row; nothing disappears.
- Full roadmap only for 42cursus (cursus id 21); other cursuses get a plain list.
- Signed-out visitors redirect to `/signin` (pages) / get 401 (API), like every other page.
- Do not run `npm run build` while `next dev` runs. Verify with `npm test`, `npm run typecheck`, `npx eslint <files>`.

## Review Focus

1. **Student not in 42cursus** (pisciner, or 42cursus ended) — page shows their other cursus as a plain list, or a clear "no cursus" message; never a crash or an empty roadmap. → Task 1 (`buildRoadmap` with no cursus 21) and Task 3 (view).
2. **Same project attempted more than once** (several `projects_users` rows for one project after a retry) — the newest attempt decides the state. → Task 1.
3. **42 down / rate-limited** — page shows the last good roadmap with the app's usual stale note, or the usual error; no blank page. → Task 2 (route returns `Envelope`, `cached`) and Task 3.
4. **Map slug not run at KL / catalogue project not in map** — map entries missing from the catalogue are skipped; catalogue projects missing from the map land in Other. → Task 1.
5. **Pick-one group with two passed members** — group counts as passed once; both chips show passed. → Task 1.

---

### Task 1: Rank map and roadmap engine

**Files:**
- Create: `src/lib/projects/ranks.ts`
- Create: `src/lib/projects/roadmap.ts`
- Test: `tests/projects-roadmap.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // ranks.ts
  export type RankEntry = { slugs: string[] };             // 1 slug = one project, >1 = pick one
  export type Rank = { rank: number; entries: RankEntry[] };
  export const CURSUS_42 = 21;
  export const RANKS: Rank[];                              // ranks 0..6, exams included as entries

  // roadmap.ts
  export type ProjectState = "passed" | "failed" | "in_progress" | "waiting_for_defense" | "available" | "locked";
  export type CatalogueProject = { id: number; slug: string; name: string; teamMax: number | null; estimatedHours: number | null };
  export type Attempt = { projectId: number; status: string; validated: boolean | null; mark: number | null;
                          markedAt: string | null; retriableAt: string | null; createdAt: string; cursusIds: number[] };
  export type RoadmapProject = { id: number; slug: string; name: string; state: ProjectState; mark: number | null;
                                 markedAt: string | null; since: string | null; retriable: boolean; retriableAt: string | null;
                                 teamMax: number | null; estimatedHours: number | null; intraUrl: string };
  export type RoadmapRank = { rank: number; unlocked: boolean; entries: { group: boolean; projects: RoadmapProject[] }[] };
  export type Roadmap = { cursusId: number; cursusName: string; level: number | null; blackholedAt: string | null;
                          currentRank: number; passed: number; total: number; ranks: RoadmapRank[]; other: RoadmapProject[] };
  export type PlainList = { cursusId: number; cursusName: string; projects: RoadmapProject[] };
  export function stateOf(attempt: Attempt | undefined, unlocked: boolean): ProjectState;
  export function buildRoadmap(input: { catalogue: CatalogueProject[]; attempts: Attempt[]; cursus: { id: number; name: string; level: number | null; blackholedAt: string | null } | null; now: Date }): Roadmap | null;
  export function buildPlainList(cursus: { id: number; name: string }, attempts: Attempt[], names: Map<number, { slug: string; name: string }>): PlainList;
  export const intraUrl: (slug: string) => string; // `https://projects.intra.42.fr/projects/${slug}`
  ```

- [ ] **Step 1: Confirm the real slugs.** With the app token, list `/cursus/21/projects` and KL `project_sessions?filter[campus_id]=34&filter[cursus_id]=21` (a throwaway script in the scratchpad, or extend `tests/live.smoke.ts` locally without committing). Record the slugs for the Common Core below. Expected: every slug in the map exists in KL's sessions; note any that don't.

- [ ] **Step 2: Write `RANKS`** in `ranks.ts` from the confirmed slugs, structured as:
  Rank 0: libft · Rank 1: ft_printf, get_next_line, born2beroot · Rank 2: push_swap, {pipex | minitalk}, {so_long | fdf | fract-ol}, exam rank 02 · Rank 3: philosophers, minishell, exam rank 03 · Rank 4: netpractice, {cub3d | minirt}, cpp modules 00–04 (one entry each), exam rank 04 · Rank 5: inception, {webserv | ft_irc}, cpp modules 05–09, exam rank 05 · Rank 6: ft_transcendence, exam rank 06.
  If Step 1 shows KL differs, follow KL and note it in the file's header comment.

- [ ] **Step 3: Write the failing tests** in `tests/projects-roadmap.test.ts` (fixture catalogue of a few slugs, `now = new Date("2026-12-10T00:00:00Z")`):
  - `stateOf`: finished+validated → `"passed"`; finished+!validated → `"failed"`; `waiting_for_correction` → `"waiting_for_defense"`; `in_progress` / `searching_a_group` / `creating_group` → `"in_progress"`; undefined+unlocked → `"available"`; undefined+locked → `"locked"`.
  - `rank 0 is always unlocked; rank 1 unlocks only when every rank-0 entry is passed`.
  - `a pick-one group counts as passed when any member passed; two passed members still count once` (Review Focus 5).
  - `the newest attempt (by createdAt) decides the state` — failed then in_progress → `"in_progress"` (Review Focus 2).
  - `failed is retriable only once retriableAt <= now`.
  - `map slugs missing from the catalogue are skipped; catalogue projects missing from the map go to other` (Review Focus 4).
  - `currentRank is the highest unlocked rank; passed/total count projects in the map that KL runs (a group counts as one)`.
  - `buildRoadmap returns null when cursus is null` (Review Focus 1).
  - `intraUrl("libft") === "https://projects.intra.42.fr/projects/libft"`.

- [ ] **Step 4: Run** `npx vitest run tests/projects-roadmap.test.ts` — Expected: FAIL (module not found).

- [ ] **Step 5: Implement `roadmap.ts`.** Pure functions only; no fetching. `since` = newest attempt's `createdAt` for in-progress / waiting states, else null.

- [ ] **Step 6: Run** `npx vitest run tests/projects-roadmap.test.ts` — Expected: PASS.

- [ ] **Step 7: Commit** `git add src/lib/projects tests/projects-roadmap.test.ts && git commit -m "feat(projects): rank map and roadmap engine"`

---

### Task 2: Projects API route

**Files:**
- Create: `src/lib/projects/load.ts`
- Create: `src/app/api/projects/route.ts`
- Modify: `src/lib/types.ts` (add `ProjectsPayload`)
- Test: `tests/routes-projects.test.ts`

**Interfaces:**
- Consumes: `buildRoadmap`, `buildPlainList`, `CatalogueProject`, `Attempt`, `CURSUS_42` (Task 1); `guarded`, `cached`, `ft`, `ONE_DAY`, `TEN_MINUTES`, `CAMPUS_KL` (existing).
- Produces:
  ```ts
  // types.ts
  export type ProjectsPayload = { roadmap: Roadmap | null; others: PlainList[] };
  // load.ts
  export function loadCatalogue(): Promise<CatalogueProject[]>;   // cached("projects:catalogue", ONE_DAY)
  export function toAttempts(rawProjectsUsers: unknown[]): Attempt[];
  // route: GET /api/projects -> Envelope<ProjectsPayload> via guarded(), cached(`projects:${login}`, TEN_MINUTES)
  ```

- [ ] **Step 1: Write the failing tests** in `tests/routes-projects.test.ts`, mocking `@/lib/session` and `@/lib/ft` as `tests/routes-register.test.ts` does:
  - `signed out → 401`.
  - `returns roadmap for a 42cursus student`: `ft.get("/users/alice")` returns cursus_users [21] + projects_users; `ft.getAll` for `/project_sessions` returns the catalogue → `data.roadmap.cursusId === 21`, `data.others` has their other cursuses.
  - `student without 42cursus → roadmap null, others has their cursus as a plain list` (Review Focus 1).
  - `42 error after a good fetch → stale envelope with the last good data` (Review Focus 3; same pattern as existing read-route tests in `tests/routes-read.test.ts`).
  - `toAttempts` maps `project.id`, `status`, `validated?`, `final_mark`, `marked_at`, `retriable_at`, `created_at`, `cursus_ids`.

- [ ] **Step 2: Run** `npx vitest run tests/routes-projects.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement `load.ts` and the route.** Catalogue: `ft.getAll("/project_sessions", { "filter[campus_id]": String(CAMPUS_KL), "filter[cursus_id]": "21" })` → `CatalogueProject` (`teamMax` from `max_people` or `solo` → 1; `estimatedHours` parsed from `estimate_time` when present, else null). User: `ft.get("/users/${login}")` (as `/api/me` does) for `cursus_users` and `projects_users`. Other cursuses: one `PlainList` each, names from the user's own `projects_users[].project`.

- [ ] **Step 4: Run** `npx vitest run tests/routes-projects.test.ts` — Expected: PASS.

- [ ] **Step 5: Commit** `git add src/lib/projects/load.ts src/app/api/projects src/lib/types.ts tests/routes-projects.test.ts && git commit -m "feat(projects): GET /api/projects serves the roadmap"`

---

### Task 3: Projects page and view

**Files:**
- Create: `src/app/projects/page.tsx`
- Create: `src/components/ProjectsView.tsx`
- Modify: `src/app/globals.css` (minimal layout only; the designer polishes later)
- Test: `tests/projects-page-view.test.ts`

**Interfaces:**
- Consumes: `ProjectsPayload`, `Roadmap`, `RoadmapProject`, `ProjectState` (Tasks 1–2); `GET /api/projects`.
- Produces: `export function RoadmapView({ roadmap, others }: ProjectsPayload): JSX.Element` (pure, testable) and `export function ProjectsView(): JSX.Element` (client wrapper that fetches, shows loading / error / stale like other views, then renders `RoadmapView`).

- [ ] **Step 1: Write the failing view tests** (`renderToStaticMarkup(createElement(RoadmapView, payload))`):
  - header shows cursus name, `level`, `Rank 02`, `6 of 22 projects passed`.
  - one row per rank, labelled `Rank 00` … `Rank 06`; current rank row has `data-current`; locked rows have `data-locked`.
  - each chip has `data-state` and its state in text for screen readers (e.g. `<span class="sr-only">passed</span>`).
  - a pick-one group renders its chips inside one `[data-group]` element.
  - an `Other` row appears only when `roadmap.other` is non-empty.
  - panel for a locked project: text `Opens when you finish Rank 01`, and **no** `<a>`/`<button>` actions (Global Constraint).
  - panel for available / in-progress / failed-retriable / passed: an `Open on intra ↗` link to `intraUrl(slug)` with `target="_blank"` and `rel="noopener noreferrer"`; available shows team size and hours; failed shows the mark and, if not yet retriable, the retry date.
  - `roadmap: null` with `others` → plain list per cursus, chips with states, no rank rows (Review Focus 1); both empty → `You're not in a cursus with projects yet.`
  - `roadmap.blackholedAt` set → in-progress panels show `N days to blackhole`.
  - panel for `waiting_for_defense`: text `Waiting for defenses` and the intra link (defense counts come with the actions plan).
  - panel for an exam entry (slug starts with `exam-rank`, or whatever Task 1 Step 1 confirms): a link `Register in Upcoming on the Dashboard` to `/`, instead of a Register action.

- [ ] **Step 2: Run** `npx vitest run tests/projects-page-view.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement** `RoadmapView` (selected chip held in `useState`; panel rendered right after the selected chip's rank row), `ProjectsView` (fetch `/api/projects`, reuse the app's existing loading / error / stale patterns from `MapView`), and `page.tsx` (same shape as `src/app/map/page.tsx`). Phone: below 760px, ranks other than the current one are `<details>` folded; done ranks folded into one `Done: Rank 00–NN` summary.

- [ ] **Step 4: Run** `npx vitest run tests/projects-page-view.test.ts` — Expected: PASS.

- [ ] **Step 5: Browser check** on the running dev server at `http://localhost:3000/projects` (signed in): chips match intra for the signed-in student, clicking a chip opens its panel, links open intra in a new tab, no console errors, nothing wider than 390px.

- [ ] **Step 6: Commit** `git add src/app/projects src/components/ProjectsView.tsx src/app/globals.css tests/projects-page-view.test.ts && git commit -m "feat(projects): roadmap page"`

---

### Task 4: Nav tab

**Files:**
- Modify: `src/components/SiteNav.tsx` (`PAGES`)
- Test: `tests/site-nav.test.ts` (create if absent)

- [ ] **Step 1: Write the failing test:** rendered nav link texts equal `["Dashboard", "Projects", "Cluster map", "Leaderboard"]`, and Projects links to `/projects`.
- [ ] **Step 2: Run** `npx vitest run tests/site-nav.test.ts` — Expected: FAIL.
- [ ] **Step 3: Add** `{ href: "/projects", label: "Projects" }` second in `PAGES`.
- [ ] **Step 4: Run** `npm test` and `npm run typecheck` — Expected: all pass.
- [ ] **Step 5: Commit** `git add src/components/SiteNav.tsx tests/site-nav.test.ts && git commit -m "feat(nav): Projects tab"`

---

## After this plan

- **User's scope test** decides which actions 42 allows. Then a follow-up plan adds `projects` to the sign-in scope and POST routes under `/api/projects/...` built on `actAsUser`, swapping the matching "Open on intra ↗" links for buttons (with confirm for Give up / Set as finished).
- **Designer pass** on the page's look (chip colours, panel, phone sheet) in the app's existing style.
