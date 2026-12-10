# 42KL Dashboard

One page for the things a 42 Kuala Lumpur student checks on intra:

- **Me**: name, level, blackhole countdown, projects in progress, evaluation points, wallet.
- **Upcoming**: intra events and exams for the KL campus, with Register / Unregister for events and Register for exams (42 only lets an exam registration be undone on intra). Click a name for its full details in a pop-up.
- **Find a student**: type a login or a name; matching 42KL students appear as you type. A profile shows the same card as yours, a radar of every skill in the cursus, skill bars, and passed / failed projects per cursus.
- **Quick links** (left of the dashboard): intra, then daily games (Wordle, Krillion, Contexto). Each opens in a new tab. The list is in `src/lib/links.ts`.
- **Cluster map** (its own page, from the "Open cluster map" button): who is logged in on each of the four floors, refreshed every 30 seconds. It only asks 42 while the map page is open.

You sign in with your 42 intra account first. Only 42KL accounts get in.

## Setup

1. On intra go to **Settings → API → Register a new app** (or open your existing app).
   - Redirect URI: `http://localhost:3000/api/auth/callback/42-school`
   - Scopes: `public` and `profile` (`profile` is what allows register / unregister)
2. Create the credentials file. It is ignored by git; never commit it.

   ```sh
   cp .env.example .env
   ```

   | Name | Value |
   |---|---|
   | `FT_UID` | the app's UID from intra |
   | `FT_SECRET` | the app's secret from intra |
   | `AUTH_SECRET` | any long random string: `openssl rand -base64 33` |

3. Install and run:

   ```sh
   npm install
   npm run dev        # http://localhost:3000
   ```

### When the secret expires

42 replaces an app's secret about every four weeks. When that happens every card shows
"The 42 app secret has expired or is wrong." Generate a new secret on the app's intra page,
put it in `FT_SECRET` in `.env`, and restart.

## Tests

```sh
npm test           # unit tests, no network
node --env-file=.env node_modules/vitest/vitest.mjs run --config vitest.live.config.ts   # 5-6 real calls to 42
```

## Pace, milestone deadline and logtime

42's API gives no pace and its black hole date is never updated, so the site does not show it. Instead:

- **Pace card and milestone bar.** A student picks their pace once (saved in the database, `paces` table). The site then shows
  the current milestone, its deadline, the days spent out of the days allowed, and a bar of all seven milestones up to the
  common core's end date, in the manner of intra's own dashboard. The days come from an unofficial table
  (`src/lib/pace.ts`), checked against one student's intra page; freezes and bonus days are not counted.
- **Which milestone.** Worked out from passed projects where the list is known (milestones 0 and 1 so far, in
  `REQUIRED` in `src/lib/pace.ts`); beyond that the student sets the milestone by hand in the same control.
- **Logtime.** Four small month calendars shaded by time logged in at a cluster seat each day, from 42's seat sessions.
- **Upcoming.** Each event or exam is a block with a date tile, what the exam covers, its length, when it starts,
  where, and how many have registered.

## Leaderboard

`/leaderboard` shows a daily board for Wordle, Krillion and Contexto. A student finishes a game, presses its
Share button and presses "Paste and post" (or pastes the copied text into the box); the site reads the score from it (`src/lib/games/parse.ts`) and posts
it under their intra login. One score per student per game per puzzle, and only for today's puzzle.

- Scores are kept in a Postgres table at Neon (`src/lib/games/store.ts`), created on first use. It needs
  `DATABASE_URL`; without it the page says the leaderboard is unavailable and the rest of the site works.
- Pasted text can be edited before pasting. The site checks its shape, not that the score is real.
- Wordle's puzzle number follows the calendar. Krillion's and Contexto's are counted on from the earliest
  post on record, so the first post for each of those games must be a genuine one from that day.

## 42 Stack

`/stack` is the dashboard's own falling-blocks game: ten shapes of 3, 4 and 5 squares, a 10 × 20 well, full rows
clear, and it speeds up every ten rows. The rules are plain functions in `src/lib/stack/engine.ts`.

- When a game ends the page sends the result and the server records it under the player's intra login
  (`/api/stack/score`). The best score of the week counts and shows in the leaderboard's "42 Stack" card.
- A week runs from Monday 08:00 Malaysian time. Earlier weeks stay in the table and can be paged back to.
- The game runs in the browser, so the server cannot prove a score is honest; it refuses numbers the rules
  cannot produce (`src/lib/stack/rules.ts`).

## Black Hole Run

`/run` is the dashboard's own maze-chase game: collect the XP dots around a 19 × 19 maze while three black holes
give chase at two-thirds of your speed; a coffee lets you clear them for a moment; an emptied maze starts a faster round. Three lives.
The rules are plain functions in `src/lib/run/engine.ts`.

- Scores work as for 42 Stack: sent when a game ends (`/api/run/score`), best of the week kept, shown in its
  own leaderboard card, new week on Monday 08:00 Malaysian time.
- Both games keep their scores through `src/lib/weekly-store.ts`, each in a table of its own.

## Deploying to Vercel

The site is deployed from this folder with the Vercel CLI (`npm install --global vercel`, then `vercel login`).

1. `vercel link` once, to create or pick the project.
2. In the project's settings, for **Production**, set `FT_UID`, `FT_SECRET`, a new `AUTH_SECRET`
   (`openssl rand -base64 33`) and `FT_HOURLY_BUDGET=300`.
3. On intra, add `https://<your address>/api/auth/callback/42-school` to the 42 app's redirect URIs.
   Keep the localhost one for local work.
4. `vercel deploy --prod`.

Things to know:

- Vercel runs several copies of the site. They share what they fetch from 42 through Vercel's Runtime Cache
  (`src/lib/ft/shared-cache.ts`); off Vercel that layer is simply absent.
- The hosted site and a local one use the same 42 app, so they share its limit of 1200 requests an hour.
- 42 rotates the app secret about every four weeks. When it does, update `FT_SECRET` on Vercel and deploy again.
- Only the production address can sign in: preview deployments have other addresses, which 42 does not know.
- `.vercelignore` lists what is not uploaded (`.env`, docs, tests, reference files).

## How it works

```
browser ──▶ our pages and /api routes (Next.js) ──▶ 42 API
              │
              ├─ src/lib/ft/client.ts   one app token, reused until it expires; ≤ 2 requests/second; paging
              ├─ src/lib/ft/cache.ts    remembers answers (30 s map, 10 min the rest); keeps the last good one if 42 is down
              ├─ src/lib/ft/trim.ts     cuts 42's big JSON down to what the page shows
              ├─ src/auth.ts            "Sign in with 42" (Auth.js); your own token stays in an encrypted cookie
              └─ src/app/api/*          locations, upcoming, me, users/[login], events/[id]/register
```

- The app secret and personal tokens never reach the browser. Reading uses the app's own token;
  your personal token is used only when you press Register or Unregister.
- The seat map is `src/data/cluster-layout.json`: 149 seats. The machine names come from intra; the seat positions
  and floor drawings come from locatepeer.vercel.app. Regenerate it with `scripts/layout-from-locatepeer.mjs`.
- All times are shown in Kuala Lumpur time; weeks run Monday to Sunday.

## Swifty Companion requirements

This project follows the 42 subject *Swifty Companion*, except that it is a website, not a mobile app.

| Requirement | Where |
|---|---|
| Mobile application | **Not met on purpose**: built for the web |
| At least 2 views | Dashboard `/` and profile `/u/<login>` (plus the sign-in screen) |
| Handle errors (login not found, network…) | `src/lib/messages.ts`, `src/lib/api.ts`; shown per card and beside the search box |
| Second view shows the login's information | `src/components/ProfileView.tsx` |
| Profile picture + at least four details | login, name, email, level, location, wallet, evaluation points. **Picture: the 42 photo**, fetched through our `/api/photo` with the app's token, since 42's image server (`cdn.intra.42.fr`) refuses photos embedded in other sites. Coloured initials show while it loads or if 42 has none. |
| Skills with level and percentage | `skillRows` in `src/lib/view.ts`; percentage = decimal part of the level (the API gives none) |
| Completed projects, including failed | `splitProjects` in `src/lib/profile.ts` |
| Navigate back to the first view | "← Back" on the profile view |
| Flexible layout for different screens | CSS grid, one column under 720 px; the map scales (`src/app/globals.css`) |
| Do not create a token per query | `appToken()` in `src/lib/ft/client.ts` |
| Use intra OAuth2 | client-credentials for reading; authorization-code sign-in in `src/auth.ts` |
| Bonus: refresh the token at expiry | app token renewed in `client.ts`; personal token in `refreshIfNeeded` (`src/lib/auth-rules.ts`) |
| Credentials in `.env`, ignored by git | `.env` in `.gitignore`; `.env.example` has names only |

## Libraries and why

| Library | Why |
|---|---|
| Next.js (React) | Page and server routes in one project, so the secret stays on the server; deploys to Vercel as-is |
| Auth.js (`next-auth`) | Handles the OAuth sign-in redirect and the encrypted session cookie; has a built-in 42 provider |
| Vitest | Runs the unit tests |

No database and no UI library.
