# 42KL one-page dashboard: design

Date: 2026-12-07 · Status: awaiting approval (revised: student search and profile view added)

## Intent

One page that shows everything the owner checks about 42 Kuala Lumpur, so they stop clicking around intra. First version: their own status, upcoming intra events and exams, and a live map of who is logged in at the clusters.

Visitors must sign in with their 42 intra account before they see the page, so the page can show each person their own name, status and registered events. For now it runs on the owner's machine (owner's intra login: `johiew`); it should be able to move to Vercel later without a rewrite.

The page should also meet every requirement of the 42 subject *Swifty Companion* (`en.subject.pdf`) except being a mobile app; the owner chose to build it for the web. Those requirements are marked **[subject]** below.

## Goals

0. **Sign-in gate:** an unsigned visitor sees only a "Sign in with 42" screen. After signing in on intra they land on the page; a "Sign out" link ends the session.
1. **Me card (the signed-in person):** photo; full name in normal text with the intra login beside or under it in smaller, muted text; 42cursus level and grade, blackhole countdown (days + date), projects in progress, evaluation points, wallet.
2. **Upcoming:** intra events and exams for campus 34, merged into one compact list, soonest first, grouped *This week / Next week / Later*. Items the signed-in person has registered for carry a "Registered" mark. Each **event** row has a Register / Unregister button that acts on intra for that person. **Exams** are not registered from here; their row links to intra. It must stay small (a slim list, not a big frame); KL posts about two events a month.
3. **Cluster map:** the real 42KL seat layout on four floor tabs (GF, 1F, 2F, 3F). Taken seats show the student's photo; hovering shows their login; clicking opens their profile view. Each tab shows how many people are on that floor, plus a total and "updated Ns ago".
4. Layout: Me card and Upcoming side by side at the top, map filling the rest below (mockup: `.superpowers/brainstorm/344182-1796627423/content/layout-v3.html`).
5. **Student search [subject]:** a search box on the dashboard takes any 42 login and opens that student's profile view. An unknown login shows "No student with the login '<x>'" beside the box and stays on the dashboard.
6. **Profile view [subject]:** a second view at its own address showing, for the searched student: profile picture; login, full name, email, 42cursus level, current location (or "Not at a cluster"), wallet, evaluation points; **skills, each with its level and a percentage**; **finished projects, passed and failed**, each with its mark and a clear pass/fail mark. A "Back" link returns to the dashboard; the browser's back button works too. Clicking the Me card opens the signed-in person's own profile; clicking a photo on the map opens that student's profile view (with a link from there to their intra page).
7. **Works on any screen size [subject]:** on a narrow (phone) screen the cards stack in one column, the map scales to the width, and nothing needs sideways scrolling. Both views.
8. **Errors handled [subject]:** login not found, no network, 42 down or rate-limited, expired session; each shows a plain message in the place it happened, never a blank page or a raw error.

## Non-goals (this version)

- Events from anywhere other than intra (Discord, Slack, Instagram, email).
- Registering for exams from this page (link to intra instead).
- Friends list, coalition standings, internship offers, evaluation slots.
- A native mobile app (the subject's mobile requirement is deliberately set aside).
- Hosting. Only keep the door open for Vercel.
- A database or any stored history.

## Anti-goals

- The 42 secret reaching the browser, the git history, or any log.
- Going over the API limits (2 requests/second, 1200/hour) and getting the app blocked.
- Committing other students' names or photos to the repo.

## Constraints (verified against the live API on 2026-12-06/07)

- Base `https://api.intra.42.fr/v2`. Token: `POST /oauth/token`, `grant_type=client_credentials`; lasts 2 hours; scope `public`.
- Requests must send a custom `User-Agent`; the default Python one gets 403, so do not rely on a library default.
- Paging: `page[size]` max 100, total in the `x-total` header.
- All times from the API are UTC. Display in `Asia/Kuala_Lumpur`.
- Campus id 34. 42cursus id 21.
- Endpoints used:
  - `GET /campus/34/locations?filter[active]=true` → `host`, `begin_at`, `user{login, image.versions.small}`. Page until done (can exceed 100 at busy times).
  - `GET /campus/34/events?filter[future]=true` → `name`, `kind`, `location`, `begin_at`, `end_at`, `nbr_subscribers`, `max_people`.
  - `GET /campus/34/exams?filter[future]=true` → `name`, `location`, `begin_at`, `end_at`, `nbr_subscribers`, `max_people`.
  - `GET /users/{id}/events` and `GET /users/{id}/exams` → what that person is registered for (both answer with the app token).
  - `GET /users/{login}` → `usual_full_name`, `displayname`, `image`, `correction_point`, `wallet`, `location`, `cursus_users[]` (`level`, `grade`, `blackholed_at`, `cursus.id`), `projects_users[]` (`project.name`, `status`).
- Profile data (checked on `johiew`, 2026-12-07): `GET /users/{login}` also gives `email`, `phone` (always `"hidden"`; do not show), `cursus_users[].skills[]` as `{name, level}` (e.g. "Algorithms & AI" 3.41; no percentage field), and `projects_users[]` with `status`, `validated?` (true / false / null), `final_mark`, `marked_at`, `project.name`. An unknown login returns 404.
- Subject rules that bind the build: do not create a token per query (cache and reuse it); refresh the token when it expires; credentials live in a file named `.env` that git ignores, and must never be committed.
- Seat layout: `reference/cluster-layout.json`, 149 seats on 4 floors, copied from intra's own cluster map and checked against 2000 recent sessions. Coordinates are in a 500×300 box; seats are 16×20; some pods carry `rotate: [45, 478, 90]`. It holds no personal data and should be moved into the app's source and committed.
- Sign-in is 42's OAuth "web application flow": `https://api.intra.42.fr/oauth/authorize` → redirect back with a code → `POST /oauth/token` → `GET /v2/me`. The redirect address must be listed on the intra app (`42 KL Data Explorer`, id 80812). It currently lists only `http://localhost:8080/callback`; **the owner has to add the new one on intra** (builder states the exact address, e.g. `http://localhost:3000/api/auth/callback/42-school`).
- Registering works only with the signed-in person's own token carrying the `profile` scope (tested 2026-12-07 on event 46174 as `johiew`): `POST /v2/events_users` with `events_user[event_id]` and `events_user[user_id]` → 201 and the new record; `DELETE /v2/events_users/{events_user id}` → 204. With scope `public` only, both return 403. The events_user id for a person and event comes from `GET /users/{id}/events_users?filter[event_id]=…`.
- A personal token lasts 2 hours and comes with a refresh token.
- The app secret expires and is rotated by 42 about every 4 weeks (current one: 3 Jan 2027). Swapping it must be a one-line config change, and an expired secret should produce a clear message, not a blank page.
- The intra app's saved redirect address is currently `http://localhost:8080/callback.` (with a stray dot). It needs replacing with the real one.
- The rate limit is per app, so it is shared by everyone signed in.
- Full API notes: `docs/42-api-reference.md`.

## Approaches considered

- **A. Next.js app (chosen by the owner).** Page plus small server routes in one project. The server routes hold the secret, call 42 and cache. Runs locally with `npm run dev`; deploys to Vercel unchanged.
- **B. Plain HTML/JS page + small Python server.** Simplest code, but a poor fit for Vercel; hosting would mean Render and its 15-minute sleep.
- **C. Static page fed by a scheduled job.** No server, but the map would be minutes old, which defeats "who is in right now".

A was picked because it is the only one that is both live and Vercel-ready.

## Design

**Shape.** A Next.js (App Router, TypeScript) project at the repo root. No database.

**Server side.** One small 42 client module: gets and caches the token (renew a few minutes before expiry, and once on a 401), sets the `User-Agent`, follows pagination, and spaces calls to stay under 2/second. Three routes return trimmed JSON, each with a short in-memory cache:

| Route | Source | Cache |
|---|---|---|
| `/api/locations` | active locations | 30 s |
| `/api/upcoming` | future events + exams, merged and sorted | 10 min |
| `/api/me` | `/users/{signed-in login}` + their registered events and exams | 10 min, per person |
| `/api/users/{login}` | `/users/{login}`, trimmed to the profile view's fields; 404 passed through as "not found" | 10 min, per login |

Two more routes act as the signed-in person: `POST /api/events/{id}/register` and `DELETE /api/events/{id}/register`. They take the user id from the session, never from the request, and on success clear that person's `/api/me` cache so the mark updates at once. On failure (full, closed, refused) show 42's message next to the row.

Routes return only the fields the page needs. Budget: about 2–4 calls per map refresh → roughly 250–500 calls/hour at worst, well under 1200.

**Sign-in.** Use Auth.js (NextAuth) with its built-in 42 School provider, scopes `public profile`. The session is an encrypted cookie; no database. Reading data still uses the app token. The person's own access and refresh tokens are kept inside the encrypted session cookie (never sent to page scripts) and used only for register / unregister; refresh when expired, and if that fails ask them to sign in again. Every page and every `/api/*` data route rejects requests without a session. Only accounts whose campus list includes Kuala Lumpur (34) get in; others see a short "42KL accounts only" message.

**Config.** A file named `.env` (git-ignored, with a committed `.env.example` holding the names but no values): `FT_UID`, `FT_SECRET`, and a random `AUTH_SECRET` for signing the session cookie. The owner's 42 values currently sit in `~/.ft42.env`.

**Page.** Client polls `/api/locations` every 30 s and the other two every 10 min, and pauses polling while the tab is hidden.

- *Me card:* fields from Goals. Name is `usual_full_name`, falling back to `displayname`. Blackhole is taken from the 42cursus entry (`cursus.id == 21`); if `blackholed_at` is null, show "No blackhole" instead of a countdown. "In progress" = `projects_users` with status `in_progress`, `waiting_for_correction` or `searching_a_group`.
- *Upcoming:* one row per item: day and time, a marker for exam vs event, name, location. A "Registered" mark where the item's id is in the person's registered events/exams. Weeks run Monday–Sunday in KL time. Empty groups collapse to one muted line ("Next week: nothing posted yet"); "Later" is hidden when empty.
- *Map:* inline SVG drawn from the layout file (seats, walls, room labels). A taken seat shows the photo clipped to the seat; the signed-in person's own seat gets a highlight ring. A session whose host is not in the layout is listed under the map as "Not on map: login @ host" rather than dropped. Default tab: the floor the signed-in person is on if at a cluster, else GF.

**Profile view.** Page at `/u/{login}`, behind the same sign-in gate. Login input is trimmed and lower-cased, and anything that is not letters, digits or `-` is rejected before calling 42.

- *Level:* 42cursus entry (`cursus.id == 21`) if the student has one, otherwise their most recently started cursus, with the cursus name shown.
- *Skills:* from that same cursus entry, highest first. Each row: name, level to two decimals, and a bar. Percentage = the fractional part of the level × 100 (3.41 → level 3, 41%), the same reading intra uses for the main level. No skills → "No skills yet".
- *Projects:* every `projects_users` entry with status `finished`, newest `marked_at` first: name, mark, and passed (`validated?` true) or failed (false). In-progress ones are listed separately above, without a mark.
- Email is shown as the API returns it; phone is not shown.

**Small screens.** One CSS breakpoint: below it, every card is full width and stacked (Me, Upcoming, Search, Map). The map keeps its 500×300 proportions and scales to the width; floor tabs stay one row.

**When things fail.** If a 42 call fails or is rate-limited, routes serve the last good data with its age, and the page shows "data from Nm ago". With no data yet, each card shows a short error on its own; one failing card never blanks the others.

## Calls made by the designer (not the owner): correct if wrong

- Reads use the app token; the personal token is used only for register / unregister. KL accounts only.
- Unregister asks "Unregister from <event>?" before acting; Register does not.
- Events carry a `prohibition_of_cancellation` field whose exact meaning is unverified; the builder should check it and, if it marks a no-cancel window, hide Unregister inside it. Otherwise rely on 42's refusal message.
- All KL events are listed, with a mark on the registered ones (rather than listing only registered ones).
- Skill percentage is the fractional part of the skill level (the API has no percentage).
- Any 42 login can be searched, not only KL students; the profile view shows in-progress projects as well as finished ones.
- Map photos open the in-app profile view rather than going straight to intra.
- Evaluation points and wallet on the Me card.
- Exams merged into the same list as events.
- Per-floor head counts on the tabs; own-seat highlight; default tab follows the owner's seat.
- Refresh times (30 s / 10 min), in-memory cache only.
- TypeScript, App Router, no UI library; plain CSS.

## Left to the builder

- Visual styling (colours, type, dark/light), within the agreed layout.
- File layout inside the Next.js project and the exact shape of the trimmed JSON.
- Tests: at minimum, unit tests for the week grouping and KL-time conversion, the blackhole countdown, the skill level → percentage rule, the passed/failed project split, login input cleaning, and a check that the layout file has 149 unique seats. Route tests against recorded sample responses, not the live API.
