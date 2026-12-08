# Hosting the dashboard on Vercel

Date: 2026-12-08. Size: a small project (one code change, then a deployment with steps for the owner).
This is step 1 of 2. Step 2, the game leaderboards, gets its own design once this is live.

## Intent

The dashboard runs only on the owner's computer. The owner wants other 42KL students to be able
to open it, first for its own sake and then so that game leaderboards make sense. It goes on
Vercel, on the owner's hobby account (`halfbakedjoon-1301`, team `joonhoeee`).

## Goals

- A public address where any 42KL student can sign in with 42 and use everything the site does
  today: their card, upcoming events and registration, student search, the cluster map, quick links.
- The hosted site stays inside 42's limits (2 requests a second, 1200 an hour) with several
  students using it at once.
- Running it locally with `npm run dev` keeps working exactly as today, with no Vercel account needed.

## Non-goals

- The leaderboards, and any database. (Step 2.)
- A custom domain. The free `*.vercel.app` address is used.
- Automatic deploys from GitHub. Deploys are made from this folder with the Vercel CLI.
- Preview deployments that can sign in. Only the production address is registered with 42.

## Would count as a failure

- The 42 app secret, or any student's 42 token, appearing in the browser, the repository or a log.
- A non-KL account getting in.
- Students seeing errors from 42's rate limit in normal use.
- The local `.env`, `en.subject.pdf`, `reference/` or `docs/` being uploaded.

## Approaches

The site remembers what it fetched from 42 in the memory of one server. Vercel runs several
short-lived copies, each with its own memory, so they need to share.

- **A. Vercel's built-in shared cache (picked by the owner).** The copies share fetched data
  through Vercel's Runtime Cache. No extra account, a small change in one file. Request pacing
  stays per copy; with the data shared there are few requests left to pace.
- **B. One hosted Redis store for cache and, later, leaderboard results.** One place for
  everything, but an add-on to install now and more code up front.
- **C. Deploy unchanged.** Quickest, but every fresh copy re-fetches (about 12 seconds for the
  first student search after a quiet spell) and several copies together could break 42's limit.

## Design

### 1. Shared cache (the only code change that matters)

`src/lib/ft/cache.ts` keeps its present behaviour and gains a second, shared layer:

- **Read:** memory first, as today. On a miss, ask the shared cache; a hit that is still fresh is
  kept in memory and returned. Only when both miss is 42 asked.
- **Write:** a successful load is put in memory and in the shared cache, together with the time
  it was fetched, so every copy reports the same "updated N ago".
- **Lifetimes:** freshness is still decided by each caller's own time (10 minutes, 30 seconds,
  one day). The shared entry is kept longer than that, so the existing "42 is down, show the
  last good data marked stale" behaviour also works on a copy that never fetched it itself.
- **Forgetting:** `invalidate` (used after registering for an event) also removes the shared entry.
- **Names:** every shared key carries a prefix for this site, because on a hobby team the
  Runtime Cache is shared by all of the team's projects.
- **Failure:** if the shared cache cannot be reached, the site behaves as it does today with
  memory only. A cache problem must never become a page error.
- **Local:** outside Vercel the shared layer is skipped (or is Vercel's own in-memory stand-in),
  so `npm run dev` and the tests need nothing new.

The 42 app token and the request pacing stay per copy. The hourly budget each copy allows itself
is lowered so that a few copies together stay under 1200 an hour.

New dependency: `@vercel/functions` (Vercel's own package for the Runtime Cache).

### 2. Project settings

- **Project name:** `42kl-dashboard`, giving `https://42kl-dashboard.vercel.app` if the name is
  free. Otherwise the builder proposes the nearest free name and the owner confirms.
- **Region:** Singapore (`sin1`), the nearest to Kuala Lumpur. One region, so one shared cache.
- **Secrets,** set as Vercel environment variables for Production only: `FT_UID`, `FT_SECRET`
  (copied from the local `.env` without being printed), and a newly generated `AUTH_SECRET`
  (not the local one). `FT_PHOTOS` stays unset.
- **Not uploaded:** a `.vercelignore` keeps `.env*`, `docs/`, `reference/`, `tests/`,
  `scripts/`, `*.pdf` and `.superpowers/` out of the upload.

### 3. Steps only the owner can do

1. On intra, open the 42 app (`42 KL Data Explorer`) and add the redirect address
   `https://<the address>/api/auth/callback/42-school`, keeping the localhost one.
2. Approve the first production deploy when the builder asks.
3. Sign in on the hosted address and confirm the checks below.

### 4. Before the first deploy

- The uncommitted seat fix (`u81z08s03` / `u81z08s04`) is committed, since a deploy from this
  folder uploads the files as they are.
- A production build is run locally once. The dev server must be stopped for it and restarted after.

### 5. Checks on the hosted site

- An unsigned visitor sees only the sign-in screen; a KL account gets in.
- Me card, Upcoming (open a pop-up, register and unregister for an event), student search, the
  cluster map, and the quick links all work.
- Loading the dashboard twice in a row, and from a second browser, does not repeat the requests
  to 42 (seen in the function logs).
- Photos: unchanged from local (coloured initials).

## Left to the builder

- How the shared layer is wired into `cached()` and how its tests stand in for the Runtime Cache.
- The exact shared lifetimes and the lowered hourly budget.
- Confirming Vercel's current function time limit covers the one slow request (loading the
  student list, about 12 seconds), and setting it explicitly if not.
- The README section on deploying.

## Builder's calls (not asked of the owner)

- Deploy from the folder with the CLI, not from GitHub.
- Singapore region; Production-only secrets; a fresh `AUTH_SECRET` for the hosted site.
- Project name `42kl-dashboard`.
- Committing the seat fix as part of this work.

## Things the owner should know

- The hosted site and the local one use the same 42 app, so they share its 1200-an-hour limit.
- Once this is live, any 42KL student who has the address can sign in and register themselves
  for events through it.
- The floor plans are locatepeer's drawings. The earlier note stands: ask their author before
  sharing the address widely.
