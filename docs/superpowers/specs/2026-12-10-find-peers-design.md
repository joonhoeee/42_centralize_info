# Find Peers — design

## Intent

The aim is to see, at a glance, which project every 42KL cadet is working on right now. Clicking a cadet's photo opens their profile on the existing `/u/[login]` page.

## Goals

- Add a **Find Peers** link to the top nav, between Dashboard and Cluster map, opening a new `/peers` page.
- On that page, show one group per project, each with the photos of the cadets currently on it.
- Make each photo a link to `/u/[login]`.
- Include cadets only: active members of the 42cursus (cursus 21) on the KL campus. Pisciners, blackholed cadets and people who left are left out.

## Non-goals

- Live data. "Now" means as of the last refresh, which happens about once an hour.
- Showing who is in the building. The cluster map already does that.
- Filtering, searching or sorting controls (possible later work).

## Anti-goals

- A page that is mostly ghosts, i.e. long-gone cadets whose projects stay "in progress" forever.
- A page that eats a big share of the app's 1200 requests per hour to 42, or slows down the rest of the dashboard.

## Approaches considered

- **A. One cached list of every cadet (chosen).** The server builds the whole grouped list and caches it for about an hour. The page makes one request. This gives the full picture at a glance, and 42 is asked only about once an hour.
- **B. Only people in the building now.** It starts from the cluster map's logged-in list. The data is fresher, but anyone at home is missing, which defeats the at-a-glance goal.
- **C. Fetch project by project.** It would take more requests than A for the same result.

## Design

- **Who counts as a cadet.** The active cadets come from `/cursus/21/cursus_users?filter[campus_id]=34&filter[active]=true`, which returns about 281 rows in roughly 3 requests. This list provides the login and photo, and it is how blackholed cadets and people who left get dropped.
- **Who is on what.** A project counts as current when its status is `in_progress`, `waiting_for_correction` or `searching_a_group`, the same set as `IN_PROGRESS` in `src/lib/profile.ts`. These are read from KL `projects_users` and kept only for the active cadets above.
- **Route.** A new `GET /api/peers`, wrapped in `guarded` + `cached("peers", ONE_HOUR, …)` like the other routes, so a 42 outage shows the last good list marked stale. It returns `{ project: string; cadets: { login; photo }[] }[]`. Photos go through `/api/photo` via the existing `photo()` helper in `trim.ts`.
- **Order.** Projects with the most cadets come first, and cadets within a project are sorted by login. A cadet on two projects appears in both groups.
- **Page.** `/peers` shows each project as a heading with its count, followed by a wrap of round photos. Hovering or focusing a photo shows the login. Each photo links to `/u/[login]`, and a photo that is missing falls back to the existing `Avatar`. A line at the top shows when the list was last refreshed, using the existing `CardStatus` style for stale data.
- **Loading.** The first load after a refresh can take tens of seconds, so the page shows a loading state while it waits.

## Left to the builder

- **How to fetch `projects_users` cheaply.** One option is the campus-wide call with a status filter, `filter[campus]=34&filter[status]=…`. The other is batching by cadet ids with `filter[user_id]=…`. Pick whichever needs fewer requests, and record the count in a comment.
- Exact styling, within the site's existing look.
- Tests: the grouping and filtering logic as a pure function, tested with fixtures like the existing `trim` tests.
