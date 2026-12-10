# Find Peers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, inline (this project does not use subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `/peers` page, linked as "Find Peers" between Dashboard and Cluster map. It shows every active 42KL cadet grouped under the project they are on now, and each photo links to `/u/[login]`.

**Architecture:** A pure function `toPeers` joins the active cadets with their current `projects_users` rows to build project groups. `GET /api/peers` loads both from 42, runs `toPeers` and caches the result for an hour with the existing `cached` helper. A client `PeersView` fetches it once and draws the groups.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Vitest (`renderToStaticMarkup` for view tests).

**Spec:** `docs/superpowers/specs/2026-12-10-find-peers-design.md`

## Global Constraints

- Cadet means an **active** 42cursus (id 21) member on campus 34. The cadets come from `/cursus/21/cursus_users` with `{ "filter[campus_id]": "34", "filter[active]": "true" }`.
- A project is current when its status is `in_progress`, `waiting_for_correction` or `searching_a_group`, i.e. the `IN_PROGRESS` set in `src/lib/profile.ts`. Export and reuse that set; do not copy it.
- Only projects whose `cursus_ids` include 21 count.
- Cache key `"peers"`, TTL one hour (`ONE_HOUR = 3_600_000`, exported from `src/lib/ft/sources.ts`).
- Photos go through the existing `photo()` helper in `trim.ts` (`/api/photo?src=…`), size `"small"`.
- Projects with the most cadets come first, with ties broken by project name A→Z. Cadets within a group are sorted by login A→Z.
- Nav order: Dashboard, Find Peers, Cluster map, Leaderboard.
- Do not run `npm run build` while `next dev` is running (it breaks sign-in). Verify with `npm test`, `npm run typecheck` and `npm run lint`.

## Review Focus

- **A current row for someone not on the active-cadet list** (blackholed, left, or a pisciner) must be dropped and must not create a group. → Task 1 test.
- **The same cadet with two current rows for one project** (e.g. a retry) must appear once in that group. → Task 1 test.
- **A cadet with no photo** must render the initials tile from `Avatar` and still link to their profile. → Task 3 test.
- **Nobody on any project** must show a plain empty message, not a blank page. → Task 3 test.
- **42 failing after a good load** must return the last list marked stale, which `cached` already handles. The route test pins that the cache key and TTL are used: two calls make one set of 42 requests. → Task 2 test.

---

### Task 1: Group cadets by current project

**Files:**
- Modify: `src/lib/profile.ts` (export `IN_PROGRESS`)
- Modify: `src/lib/types.ts` (add `Peer`, `PeerGroup`)
- Modify: `src/lib/ft/trim.ts` (add `toPeers`)
- Test: `tests/peers.test.ts`

**Interfaces:**
- Produces:
  - `export type Peer = { login: string; photo: string | null }` in `types.ts`
  - `export type PeerGroup = { project: string; cadets: Peer[] }` in `types.ts`
  - `export function toPeers(cadets: unknown[], projectsUsers: unknown[]): PeerGroup[]` in `trim.ts`
  - The raw shapes it reads:
    - cadets are `cursus_users` rows: `{ user: { id: number; login: string; image?: RawImage } }`
    - projects are `projects_users` rows: `{ status: string; cursus_ids?: number[]; project: { name: string }; user: { id: number } }`. They are matched to cadets by `user.id`.

- [ ] **Step 1: Write the failing tests** in `tests/peers.test.ts`

```ts
import { toPeers } from "@/lib/ft/trim";
const via = (src: string) => `/api/photo?src=${encodeURIComponent(src)}`;
const cadet = (id: number, login: string, small?: string) => ({ user: { id, login, image: small ? { versions: { small } } : null } });
const pu = (userId: number, project: string, status = "in_progress", cursus_ids = [21]) => ({ status, cursus_ids, project: { name: project }, user: { id: userId } });
const cadets = [cadet(1, "carol", "https://cdn.example/c.jpg"), cadet(2, "alice"), cadet(3, "bob")];

test("groups cadets by current project, biggest group first, logins A→Z", () => {
  expect(toPeers(cadets, [pu(1, "minishell"), pu(2, "minishell", "waiting_for_correction"), pu(3, "cub3d", "searching_a_group")])).toEqual([
    { project: "minishell", cadets: [{ login: "alice", photo: null }, { login: "carol", photo: via("https://cdn.example/c.jpg") }] },
    { project: "cub3d", cadets: [{ login: "bob", photo: null }] },
  ]);
});

test("equal-sized groups are ordered by project name", () => {
  expect(toPeers(cadets, [pu(1, "philosophers"), pu(2, "cub3d")]).map((g) => g.project)).toEqual(["cub3d", "philosophers"]);
});

test("finished rows, non-cursus-21 rows and people who are not active cadets are left out", () => {
  expect(toPeers(cadets, [pu(1, "libft", "finished"), pu(2, "C Piscine Shell 00", "in_progress", [9]), pu(99, "minishell")])).toEqual([]);
});

test("a cadet on two projects appears in both; two rows for one project count once", () => {
  const groups = toPeers(cadets, [pu(2, "minishell"), pu(2, "minishell"), pu(2, "Exam Rank 03")]);
  expect(groups).toEqual([
    { project: "Exam Rank 03", cadets: [{ login: "alice", photo: null }] },
    { project: "minishell", cadets: [{ login: "alice", photo: null }] },
  ]);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/peers.test.ts`. Expected: FAIL, because `toPeers` is not exported.

- [ ] **Step 3: Implement.** Export `IN_PROGRESS` from `profile.ts`, add `Peer`/`PeerGroup` to `types.ts`, and add `toPeers` to `trim.ts`. Build a `Map<userId, Peer>` from the cadets and a `Map<projectName, Map<login, Peer>>` from the rows that pass the status and cursus checks and have a known user id. Then sort as described in Global Constraints.

- [ ] **Step 4: Run** `npx vitest run tests/peers.test.ts tests/profile.test.ts tests/trim.test.ts`. Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/profile.ts src/lib/types.ts src/lib/ft/trim.ts tests/peers.test.ts
git commit -m "feat(peers): group active cadets by their current project"
```

### Task 2: `GET /api/peers`

**Files:**
- Modify: `src/lib/ft/sources.ts` (add `export const ONE_HOUR = 3_600_000`)
- Create: `src/app/api/peers/route.ts`
- Test: `tests/routes-peers.test.ts`

**Interfaces:**
- Consumes: `toPeers` and `PeerGroup` from Task 1. Also `guarded` (`src/lib/api.ts`), `cached` (`src/lib/ft/cache.ts`), `ft.getAll`, and `CAMPUS_KL`.
- Produces: `GET()` returning `Envelope<PeerGroup[]>` as JSON, or the usual `ApiError` (401 without a session).

The 42 calls, in order:
1. `ft.getAll("/cursus/21/cursus_users", { "filter[campus_id]": "34", "filter[active]": "true" })`
2. The cadet user ids in batches of 100, one call per batch: `ft.getAll("/projects_users", { "filter[user_id]": ids.join(","), "filter[status]": "in_progress,waiting_for_correction,searching_a_group" })`. Build the status string from `IN_PROGRESS`. Batching keeps the URL short, and with about 281 cadets this makes roughly 3 calls of a few pages each. Put that request count in a one-line comment.

Then `toPeers(cadets, rows.flat())`. Mark the route `export const dynamic = "force-dynamic"` like `locations`.

- [ ] **Step 1: Write the failing tests** in `tests/routes-peers.test.ts`. Mock the session and `@/lib/ft` exactly as `tests/routes-read.test.ts` does, and call `clearAll()` in `beforeEach`.
  - `"no session → 401"`: `GET()` status 401, and `ft.getAll` is not called.
  - `"loads active cadets, then their current projects, and caches for the hour"`: mock `getAll` to return `[{ user: { id: 1, login: "alice", image: null } }]` for the cursus_users path and `[{ status: "in_progress", cursus_ids: [21], project: { name: "minishell" }, user: { id: 1 } }]` for `/projects_users`. Call `GET()` twice. Expect `ft.getAll` called exactly 2 times, the first call with `("/cursus/21/cursus_users", { "filter[campus_id]": "34", "filter[active]": "true" })`, and the second with `("/projects_users", { "filter[user_id]": "1", "filter[status]": "in_progress,waiting_for_correction,searching_a_group" })`. Expect the body `data` to equal `[{ project: "minishell", cadets: [{ login: "alice", photo: null }] }]` and `stale` to be `false`.
  - `"250 cadets → three projects_users batches of 100, 100, 50 ids"`: assert the `filter[user_id]` split lengths are `[100, 100, 50]`.

- [ ] **Step 2: Run** `npx vitest run tests/routes-peers.test.ts`. Expected: FAIL, because the module was not found.

- [ ] **Step 3: Implement** `src/app/api/peers/route.ts` and `ONE_HOUR`.

- [ ] **Step 4: Run** `npx vitest run tests/routes-peers.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ft/sources.ts src/app/api/peers/route.ts tests/routes-peers.test.ts
git commit -m "feat(peers): /api/peers, cached for an hour"
```

### Task 3: The Find Peers page and nav link

**Files:**
- Create: `src/components/PeersView.tsx` (client: `PeersView` + exported `PeerGroups`)
- Create: `src/app/peers/page.tsx` (same shape as `src/app/map/page.tsx`)
- Modify: `src/components/SiteNav.tsx` (insert `{ href: "/peers", label: "Find Peers" }` second)
- Modify: `src/app/globals.css` (peers styles)
- Test: `tests/peers-view.test.ts`

**Interfaces:**
- Consumes: `PeerGroup` from Task 1, and `/api/peers` from Task 2. It also uses `usePolling<PeerGroup[]>("/api/peers", ONE_HOUR)`, `CardStatus`, `useNow`, `Avatar` and `next/link`.
- Produces:
  - `export function PeerGroups({ groups }: { groups: PeerGroup[] })`: pure markup, tested.
  - `export function PeersView()`: wraps it with fetching, the `CardStatus` line and the heading "Find Peers".

The markup `PeerGroups` must produce:
- Each group is a `<section class="peer-group">` with `<h2>{project} <span class="muted">{count}</span></h2>`, followed by `<ul class="peer-list">`.
- Each cadet is `<li><a href="/u/{login}" title="{login}" aria-label="{login}"><Avatar photo login size={44} /></a></li>`.
- When `groups` is empty, it renders `<p class="muted">Nobody is on a project right now.</p>`.

`PeersView` shows `CardStatus` (which covers "Loading…", errors and stale data) and then, once data is there, `PeerGroups`. It also shows a line `Updated {minutesAgo(env.fetchedAt, now)}m ago`, so "now" is honest. Use `<main className="stack peers-page">`.

- [ ] **Step 1: Write the failing tests** in `tests/peers-view.test.ts`. Mock `next/link` as in `tests/leaderboard-view.test.ts` and render `PeerGroups` with `renderToStaticMarkup`.
  - `"each project is a heading with its count, and each cadet links to their profile"`: for groups `[{ project: "minishell", cadets: [{ login: "alice", photo: "/api/photo?src=x" }, { login: "bob", photo: null }] }]`, the output contains `minishell <span class="muted">2</span>`, `href="/u/alice"` and `href="/u/bob"`, in that order.
  - `"a cadet without a photo gets the initials tile"`: the output contains `class="avatar initials"` and `BO`.
  - `"no groups → the empty message"`: the output contains `Nobody is on a project right now.`.

- [ ] **Step 2: Run** `npx vitest run tests/peers-view.test.ts`. Expected: FAIL, because the module was not found.

- [ ] **Step 3: Implement** `PeersView.tsx` and `page.tsx`, then add the nav entry and CSS. The CSS covers `.peer-group h2` (the site's card heading size), `.peer-list` (flex wrap, gap 8px, no bullets) and `.peer-list a:focus-visible` (accent ring). It must work at phone width with no horizontal scroll.

- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint`. Expected: all pass.

- [ ] **Step 5: Check in the running app.** Open `/peers` while signed in. The page should show groups with photos, clicking a photo should open `/u/{login}`, and "Find Peers" should be highlighted in the nav between Dashboard and Cluster map.

- [ ] **Step 6: Commit**

```bash
git add src/components/PeersView.tsx src/app/peers/page.tsx src/components/SiteNav.tsx src/app/globals.css tests/peers-view.test.ts
git commit -m "feat(peers): Find Peers page, linked from the nav"
```
