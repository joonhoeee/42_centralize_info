# 42KL Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A sign-in-gated web page for 42 Kuala Lumpur showing the signed-in student's status, upcoming intra events and exams (with register / unregister), a live four-floor cluster map, and a student search with a profile view.

**Architecture:** One Next.js project at the repo root. Server route handlers hold the 42 credentials, call the 42 API through a single client (cached app token, throttled, paginated) and serve trimmed JSON through a small in-memory cache that falls back to the last good data. Auth.js handles "Sign in with 42"; the person's own token lives only in the encrypted session cookie and is used only for register / unregister. The browser polls the routes and draws the map as inline SVG from a committed layout file.

**Tech Stack:** Node 26, Next.js 15 (App Router, TypeScript, `src/` dir), Auth.js v5 (`next-auth@beta`, provider `next-auth/providers/42-school`), Vitest, plain CSS. No database, no UI library.

**Spec:** `docs/superpowers/specs/2026-12-07-42kl-landing-page-design.md` (read it first). API notes: `docs/42-api-reference.md`. Subject: `en.subject.pdf` (everything except "mobile app" applies).

## Global Constraints

- 42 base URL `https://api.intra.42.fr/v2`; campus id `34`; 42cursus id `21`.
- Every request to 42 sends `User-Agent: 42kl-dashboard/1.0`. Never rely on a default.
- At most 2 requests/second and 1200/hour to 42, shared by all users. The client spaces request starts by ≥ 550 ms.
- Do not create a token per query: the app token is fetched once and reused until 5 minutes before expiry; renew once on a 401.
- Credentials live in `.env` (git-ignored): `FT_UID`, `FT_SECRET`, `AUTH_SECRET`. `.env.example` is committed with names only. `FT_SECRET` and personal tokens never appear in client code, responses, logs, or git.
- Never commit other students' names, logins or photos. Test fixtures use invented people (`alice`, `bob`, `carol`). `reference/` and `.superpowers/` stay git-ignored.
- All times from 42 are UTC; all display and week grouping use `Asia/Kuala_Lumpur`. Weeks run Monday–Sunday.
- Sign-in scopes: `public profile`. Only accounts whose campus list includes id 34 get in.
- Phone numbers are never shown.
- Exact user-facing copy:
  - secret problem: `The 42 app secret has expired or is wrong. Update FT_SECRET in .env and restart.`
  - unknown login: `No student with the login '<login>'`
  - 42 unreachable / 5xx: `Can't reach 42 right now.`
  - rate-limited: `42 is rate-limiting this app. Try again in a minute.`
  - session gone: `Your session has expired. Sign in again.`
  - wrong campus: `42KL accounts only`
  - stale data: `data from <N>m ago`
  - empty week: `Next week: nothing posted yet` / `This week: nothing posted yet`
- Work on a branch named `dashboard`. Commit after each task.

## Review Focus

1. **Expired or wrong app secret** (42 rotates it about every 4 weeks; current one ends 3 Jan 2027): every card shows the secret message, not a blank page or a stack trace. → Task 3 test, Task 5 test.
2. **Week boundary in KL time:** an item at Sunday 16:30 UTC is Monday 00:30 in KL and belongs to the *next* KL week. → Task 2 test.
3. **Students with missing data** (no 42cursus entry, `image.link` null, `blackholed_at` null, no skills, no finished projects): Me card and profile view still render with the fallbacks the spec names. → Task 2 and Task 5 tests.
4. **Busy or odd cluster data:** more than 100 active sessions (two pages), a host that is not in the layout, the same login on two hosts: nobody is dropped and nothing crashes. → Task 3 and Task 1 tests.
5. **Register / unregister going wrong:** double click, already registered, not registered, 42 refuses, personal token expired and refresh fails: the row shows a message and the list stays correct. → Task 6 tests.

---

## File Structure

```
.env.example                      names only
src/data/cluster-layout.json      copied from reference/cluster-layout.json
src/lib/types.ts                  shared types (below)
src/lib/layout.ts                 floors, host→floor, counts, unmapped
src/lib/time.ts                   KL time: week grouping, labels, day counts
src/lib/profile.ts                login cleaning, skill %, cursus pick, project split
src/lib/ft/client.ts              42 client: token, throttle, pagination, errors
src/lib/ft/cache.ts               TTL cache with stale-on-error
src/lib/ft/index.ts               singleton client from process.env
src/lib/ft/trim.ts                raw 42 JSON → our types
src/lib/messages.ts               the exact copy above, keyed by error kind
src/auth.ts                       Auth.js config
src/lib/session.ts                requireSession(), getUserAccessToken()
src/app/api/auth/[...nextauth]/route.ts
src/app/api/locations/route.ts
src/app/api/upcoming/route.ts
src/app/api/me/route.ts
src/app/api/users/[login]/route.ts
src/app/api/events/[id]/register/route.ts
src/app/layout.tsx, globals.css
src/app/page.tsx                  dashboard (view 1)
src/app/signin/page.tsx, src/app/denied/page.tsx
src/app/u/[login]/page.tsx        profile (view 2)
src/components/usePolling.ts, MeCard.tsx, Upcoming.tsx, ClusterMap.tsx, SearchBox.tsx, ProfileView.tsx
tests/*.test.ts, tests/fixtures/*.json
```

Shared types, defined in Task 1 and used everywhere:

```ts
// src/lib/types.ts
export type FloorId = "GF" | "1F" | "2F" | "3F";
export type Seat = { host: string; x: number; y: number; rotate?: [number, number, number] };
export type Floor = { id: FloorId; seats: Seat[]; walls: [number, number, number, number][]; labels: [string, number, number][] };
export type Occupant = { host: string; login: string; photo: string | null; since: string };
export type UpcomingItem = { kind: "event" | "exam"; id: number; name: string; location: string | null; beginAt: string; endAt: string; subscribers: number; maxPeople: number | null };
export type Me = { id: number; login: string; fullName: string; photo: string | null; level: number | null; grade: string | null; cursusName: string | null; blackholedAt: string | null; inProgress: string[]; evalPoints: number; wallet: number; host: string | null; registeredEventIds: number[]; registeredExamIds: number[] };
export type FinishedProject = { name: string; mark: number | null; passed: boolean; markedAt: string | null };
export type Profile = { login: string; fullName: string; email: string | null; photo: string | null; level: number | null; cursusName: string | null; host: string | null; wallet: number; evalPoints: number; skills: { name: string; level: number }[]; inProgress: string[]; finished: FinishedProject[] };
export type Envelope<T> = { data: T; fetchedAt: number; stale: boolean };
export type ErrorKind = "secret" | "notfound" | "ratelimit" | "upstream" | "network" | "session" | "refused";
export type ApiError = { error: { kind: ErrorKind; message: string } };
```

---

### Task 1: Project scaffold, credentials file, seat layout

**Files:**
- Create: Next.js scaffold at repo root, `.env.example`, `.env`, `vitest.config.ts`, `src/lib/types.ts`, `src/data/cluster-layout.json`, `src/lib/layout.ts`
- Modify: `.gitignore`
- Test: `tests/layout.test.ts`

**Interfaces:**
- Produces: all types above; from `src/lib/layout.ts`: `FLOORS: Floor[]`, `floorOfHost(host: string): FloorId | null`, `countByFloor(occ: Occupant[]): Record<FloorId, number>`, `unmapped(occ: Occupant[]): Occupant[]`.

- [ ] **Step 1: Branch and scaffold.** `git checkout -b dashboard`. The repo root is not empty, so scaffold in a temp dir and move the files in: `npx create-next-app@15 /tmp/kl-app --ts --app --src-dir --eslint --no-tailwind --import-alias "@/*" --use-npm --yes`, then copy everything except `.git` and `README.md` into the repo root. `npm i next-auth@beta` and `npm i -D vitest`. Add scripts `"test": "vitest run"`. `vitest.config.ts` sets the `@` alias to `./src` and `environment: "node"`.
- [ ] **Step 2: Credentials.** Append to `.gitignore`: `.env`, `.env*.local`, `node_modules/`, `.next/` (keep the existing `reference/` and `.superpowers/` lines). Write `.env.example` with `FT_UID=`, `FT_SECRET=`, `AUTH_SECRET=` and a one-line comment for each. Create `.env` without printing secrets: `cp ~/.ft42.env .env && printf 'AUTH_SECRET=%s\n' "$(openssl rand -base64 33)" >> .env && chmod 600 .env`. Verify: `git check-ignore .env` prints `.env`.
- [ ] **Step 3: Layout data.** `cp reference/cluster-layout.json src/data/cluster-layout.json`.
- [ ] **Step 4: Write the failing test** `tests/layout.test.ts`:

```ts
import { FLOORS, floorOfHost, countByFloor, unmapped } from "@/lib/layout";
const occ = (host: string, login = "alice") => ({ host, login, photo: null, since: "2026-12-07T01:00:00.000Z" });

test("layout has 149 unique seats on four floors", () => {
  const hosts = FLOORS.flatMap(f => f.seats.map(s => s.host));
  expect(FLOORS.map(f => [f.id, f.seats.length])).toEqual([["GF", 32], ["1F", 55], ["2F", 29], ["3F", 33]]);
  expect(new Set(hosts).size).toBe(149);
});
test("floorOfHost", () => {
  expect(floorOfHost("u82z05s02")).toBe("GF");
  expect(floorOfHost("u81z10s05")).toBe("1F");
  expect(floorOfHost("u90z03s04")).toBe("2F");
  expect(floorOfHost("u90z06s01")).toBe("3F");
  expect(floorOfHost("u99z01s01")).toBeNull();
});
test("counts per floor; unknown hosts are kept aside, not dropped", () => {
  const list = [occ("u82z05s02"), occ("u82z05s06", "bob"), occ("u81z10s05", "carol"), occ("u99z01s01", "dave")];
  expect(countByFloor(list)).toEqual({ GF: 2, "1F": 1, "2F": 0, "3F": 0 });
  expect(unmapped(list).map(o => o.login)).toEqual(["dave"]);
});
test("same login on two hosts counts twice", () => {
  expect(countByFloor([occ("u82z05s02"), occ("u82z05s06")]).GF).toBe(2);
});
```

- [ ] **Step 5:** Run `npm test -- layout`. Expected: FAIL, cannot resolve `@/lib/layout`.
- [ ] **Step 6:** Write `src/lib/types.ts` (block above) and `src/lib/layout.ts` with the four exports, building a host→floor `Map` once from the JSON.
- [ ] **Step 7:** Run `npm test -- layout`. Expected: 4 passed. Run `npm run build`. Expected: build succeeds.
- [ ] **Step 8: Commit.** `git add -A && git status --short` (confirm `.env` and `reference/` are absent), then `git commit -m "chore: scaffold Next.js app with seat layout"`.

---

### Task 2: Pure rules: KL time and profile maths

**Files:**
- Create: `src/lib/time.ts`, `src/lib/profile.ts`
- Test: `tests/time.test.ts`, `tests/profile.test.ts`

**Interfaces:**
- Produces from `time.ts`: `weekGroup(iso: string, now: Date): "this" | "next" | "later"`, `formatWhen(iso: string, now: Date): string`, `daysUntil(iso: string, now: Date): number` (whole KL calendar days, negative if past), `minutesAgo(ms: number, now: number): number`.
- Produces from `profile.ts`: `cleanLogin(raw: string): string | null`, `skillPercent(level: number): { whole: number; percent: number }`, `pickCursus<T extends { cursus_id: number; begin_at: string }>(list: T[]): T | null`, `splitProjects(list: RawProjectUser[]): { inProgress: string[]; finished: FinishedProject[] }` where `RawProjectUser = { status: string; "validated?": boolean | null; final_mark: number | null; marked_at: string | null; project: { name: string } }`.

- [ ] **Step 1: Write the failing tests.**

```ts
// tests/time.test.ts — now = Mon 7 Dec 2026 10:00 KL
import { weekGroup, formatWhen, daysUntil } from "@/lib/time";
const now = new Date("2026-12-07T02:00:00.000Z");
test("week grouping follows KL time, Monday to Sunday", () => {
  expect(weekGroup("2026-12-08T06:30:00.000Z", now)).toBe("this");   // Tue 14:30 KL
  expect(weekGroup("2026-12-13T15:30:00.000Z", now)).toBe("this");   // Sun 23:30 KL
  expect(weekGroup("2026-12-13T16:30:00.000Z", now)).toBe("next");   // Mon 00:30 KL
  expect(weekGroup("2026-12-20T15:59:00.000Z", now)).toBe("next");   // Sun 23:59 KL
  expect(weekGroup("2026-12-20T16:00:00.000Z", now)).toBe("later");
});
test("labels", () => {
  expect(formatWhen("2026-12-07T09:00:00.000Z", now)).toBe("Today 17:00");
  expect(formatWhen("2026-12-08T06:30:00.000Z", now)).toBe("Tomorrow 14:30");
  expect(formatWhen("2026-12-11T09:45:00.000Z", now)).toBe("Fri 11 Dec 17:45");
});
test("days until blackhole counts KL calendar days", () => {
  expect(daysUntil("2027-04-20T00:42:00.000Z", now)).toBe(134);
  expect(daysUntil("2026-12-07T15:59:00.000Z", now)).toBe(0);
  expect(daysUntil("2026-12-06T02:00:00.000Z", now)).toBe(-1);
});
```

```ts
// tests/profile.test.ts
import { cleanLogin, skillPercent, pickCursus, splitProjects } from "@/lib/profile";
test("cleanLogin", () => {
  expect(cleanLogin("  JoHiew ")).toBe("johiew");
  expect(cleanLogin("hbinti-d")).toBe("hbinti-d");
  for (const bad of ["", "   ", "../x", "a b", "a/b", "a?b=1", "x".repeat(33)]) expect(cleanLogin(bad)).toBeNull();
});
test("skillPercent is the decimal part, safe against float noise", () => {
  expect(skillPercent(3.41)).toEqual({ whole: 3, percent: 41 });
  expect(skillPercent(1.6400000000000001)).toEqual({ whole: 1, percent: 64 });
  expect(skillPercent(1.3599999999999999)).toEqual({ whole: 1, percent: 36 });
  expect(skillPercent(2.999)).toEqual({ whole: 2, percent: 99 });
  expect(skillPercent(0)).toEqual({ whole: 0, percent: 0 });
});
test("pickCursus prefers 42cursus, else the most recently started, else null", () => {
  const a = { cursus_id: 9, begin_at: "2026-06-01T00:00:00Z" }, b = { cursus_id: 21, begin_at: "2026-08-01T00:00:00Z" }, c = { cursus_id: 3, begin_at: "2026-09-01T00:00:00Z" };
  expect(pickCursus([a, b, c])).toBe(b);
  expect(pickCursus([a, c])).toBe(c);
  expect(pickCursus([])).toBeNull();
});
test("splitProjects keeps failed ones and orders finished newest first", () => {
  const p = (name: string, status: string, v: boolean | null, mark: number | null, at: string | null) => ({ status, "validated?": v, final_mark: mark, marked_at: at, project: { name } });
  const r = splitProjects([p("old-pass", "finished", true, 100, "2026-09-01T00:00:00Z"), p("fail", "finished", false, 42, "2026-10-01T00:00:00Z"), p("doing", "in_progress", null, null, null), p("waiting", "waiting_for_correction", null, null, null), p("group", "searching_a_group", null, null, null), p("parent", "parent", null, null, null)]);
  expect(r.inProgress).toEqual(["doing", "waiting", "group"]);
  expect(r.finished).toEqual([{ name: "fail", mark: 42, passed: false, markedAt: "2026-10-01T00:00:00Z" }, { name: "old-pass", mark: 100, passed: true, markedAt: "2026-09-01T00:00:00Z" }]);
});
```

- [ ] **Step 2:** Run `npm test -- time profile`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement both files. KL has no daylight saving, so KL wall time is UTC+8; use `Intl.DateTimeFormat` with `timeZone: "Asia/Kuala_Lumpur"` for labels. `skillPercent`: `percent = Math.floor(level * 100 + 1e-6) % 100`, `whole = Math.floor(level + 1e-9)`. `cleanLogin`: trim, lower-case, accept only `/^[a-z0-9-]{1,32}$/`.
- [ ] **Step 4:** Run `npm test -- time profile`. Expected: all pass.
- [ ] **Step 5: Commit.** `git commit -am "feat: KL time and profile rules"` (add the new files first).

---

### Task 3: 42 client and cache

**Files:**
- Create: `src/lib/ft/client.ts`, `src/lib/ft/cache.ts`, `src/lib/ft/index.ts`, `src/lib/messages.ts`
- Test: `tests/ft-client.test.ts`, `tests/cache.test.ts`

**Interfaces:**
- Produces from `client.ts`:
  - `class FtError extends Error { kind: ErrorKind; status: number }`
  - `createFtClient(opts: { uid: string; secret: string; fetchImpl?: typeof fetch; now?: () => number; sleep?: (ms: number) => Promise<void> }): FtClient`
  - `type FtClient = { get<T>(path: string, params?: Record<string, string>): Promise<T>; getAll<T>(path: string, params?: Record<string, string>): Promise<T[]>; asUser(accessToken: string): { post<T>(path: string, form: Record<string, string>): Promise<T>; delete(path: string): Promise<void> } }`
  - Status → kind: token call 401 → `secret`; 404 → `notfound`; 429 → `ratelimit`; other non-2xx → `upstream` (for `asUser` calls, 400/403/422 → `refused` with 42's `message` or `error` text as the message); thrown fetch → `network`.
- Produces from `cache.ts`: `cached<T>(key: string, ttlMs: number, load: () => Promise<T>, now?: () => number): Promise<Envelope<T>>`, `invalidate(key: string): void`, `clearAll(): void`.
- Produces from `index.ts`: `ft: FtClient` built from `process.env.FT_UID` / `FT_SECRET` (throws `FtError` kind `secret` if either is missing).
- Produces from `messages.ts`: `messageFor(kind: ErrorKind, detail?: string): string` returning the exact copy in Global Constraints (`notfound` uses `detail` as the login; `refused` returns `detail`).

- [ ] **Step 1: Write the failing tests.** Use a scripted fake `fetchImpl` that records `{ url, method, headers, body }` and returns queued `Response`s; `sleep` records its argument and resolves at once; `now` is a mutable number.

```ts
// tests/ft-client.test.ts: assertions each test must make
test("fetches the token once and reuses it")            // 3 gets → exactly 1 POST /oauth/token; body has grant_type=client_credentials
test("sends our User-Agent and bearer token")            // headers["User-Agent"] === "42kl-dashboard/1.0"; Authorization === "Bearer t1"
test("renews 5 minutes before expiry")                   // expires_in 7200; advance now by 6901s → next get triggers a 2nd token POST
test("on a 401 renews once and retries once")            // 401 then 200 → resolves; 401 then 401 → rejects FtError kind "upstream"
test("token call 401 becomes kind secret")               // rejects FtError { kind: "secret" }
test("404 → notfound, 429 → ratelimit, 500 → upstream, thrown fetch → network")
test("getAll follows pages until x-total is reached")    // x-total 150: page 1 has 100, page 2 has 50 → returns 150, requested page[number]=1 and 2 with page[size]=100
test("getAll stops on a short page when x-total is missing")
test("spaces request starts by at least 550 ms")         // two gets back to back → sleep called with a value in (0, 550]
test("asUser.post sends form fields with the user's token, not the app token")
test("asUser 422 becomes kind refused carrying 42's message")  // body {"message":"Event is full"} → error.message === "Event is full"
```

```ts
// tests/cache.test.ts
test("returns fresh data without reloading inside the ttl")     // load called once for two calls; stale === false
test("reloads after the ttl")
test("on load failure serves the last good data as stale")      // { stale: true, fetchedAt: <old> }
test("on load failure with nothing cached, rethrows")
test("concurrent calls share one load")                          // two awaits started together → load called once
test("invalidate forces a reload")
```

- [ ] **Step 2:** Run `npm test -- ft-client cache`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement `client.ts`, `cache.ts`, `messages.ts`, `index.ts`. Query keys such as `filter[active]` must be percent-encoded (`URLSearchParams` does this). The throttle is a single promise chain so concurrent callers queue.
- [ ] **Step 4:** Run `npm test -- ft-client cache`. Expected: all pass.
- [ ] **Step 5: Live smoke check** (uses `.env`, 2 requests to 42). Add `tests/live.smoke.ts` asserting `(await ft.get<{ name: string }>("/campus/34")).name === "Kuala Lumpur"`, and `vitest.live.config.ts` that includes only that file (the main config must exclude `tests/live.*`). Run `node --env-file=.env node_modules/vitest/vitest.mjs run --config vitest.live.config.ts`. Expected: 1 passed.
- [ ] **Step 6: Commit.** `git commit -m "feat: 42 API client with token reuse, throttle and stale cache"`.

---

### Task 4: Sign-in gate

**Files:**
- Create: `src/auth.ts`, `src/lib/session.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/app/signin/page.tsx`, `src/app/denied/page.tsx`
- Modify: `src/app/page.tsx` (temporary: shows "Signed in as <login>" and a Sign out button)
- Test: `tests/auth-rules.test.ts`

**Interfaces:**
- Produces from `auth.ts`: `{ handlers, auth, signIn, signOut }` plus two exported pure helpers so they can be tested: `isKlAccount(profile: { campus?: { id: number }[] }): boolean`, `refreshIfNeeded(token: UserToken, now: number, doRefresh: (refreshToken: string) => Promise<{ access_token: string; refresh_token: string; expires_in: number }>): Promise<UserToken>` with `type UserToken = { userId: number; login: string; accessToken: string; refreshToken: string; expiresAt: number; error?: "refresh_failed" }`.
- Produces from `session.ts`: `requireSession(): Promise<{ userId: number; login: string } | null>` (null when there is no session or `error` is set), `getUserAccessToken(req: Request): Promise<string | null>` (reads the JWT with `getToken` from `next-auth/jwt`; null if absent or refresh failed).

- [ ] **Step 1: Write the failing test.**

```ts
// tests/auth-rules.test.ts
import { isKlAccount, refreshIfNeeded } from "@/auth";
test("only campus 34 accounts pass", () => {
  expect(isKlAccount({ campus: [{ id: 1 }, { id: 34 }] })).toBe(true);
  expect(isKlAccount({ campus: [{ id: 1 }] })).toBe(false);
  expect(isKlAccount({})).toBe(false);
});
const tok = { userId: 1, login: "alice", accessToken: "a1", refreshToken: "r1", expiresAt: 10_000 };
// expiresAt is in seconds; now is in ms. A token counts as expired from 60 s before expiresAt.
test("a live token is returned untouched and no refresh is made", async () => {
  const spy = vi.fn();
  expect(await refreshIfNeeded(tok, 9_939_999, spy)).toBe(tok);
  expect(spy).not.toHaveBeenCalled();
});
test("an expired token is refreshed and both tokens are replaced", async () => {
  const out = await refreshIfNeeded(tok, 9_940_000, async r => { expect(r).toBe("r1"); return { access_token: "a2", refresh_token: "r2", expires_in: 7200 }; });
  expect(out).toMatchObject({ accessToken: "a2", refreshToken: "r2", expiresAt: 9_940 + 7200 });
  expect(out.error).toBeUndefined();
});
test("a failed refresh marks the token so the user is asked to sign in again", async () => {
  const out = await refreshIfNeeded(tok, 10_000_000, async () => { throw new Error("nope"); });
  expect(out.error).toBe("refresh_failed");
});
```

- [ ] **Step 2:** Run `npm test -- auth-rules`. Expected: FAIL.
- [ ] **Step 3:** Implement `auth.ts`: provider `FortyTwoSchool({ clientId: process.env.FT_UID, clientSecret: process.env.FT_SECRET, authorization: { params: { scope: "public profile" } } })`; `session: { strategy: "jwt" }`; `pages: { signIn: "/signin" }`; `signIn` callback returns `"/denied"` unless `isKlAccount(profile)`; `jwt` callback stores the `UserToken` fields on first sign-in and calls `refreshIfNeeded` afterwards (refresh = `POST https://api.intra.42.fr/oauth/token` with `grant_type=refresh_token`, our `User-Agent`); `session` callback exposes only `userId` and `login`, never the tokens. Implement `session.ts`, the route file (`export const { GET, POST } = handlers`), `/signin` (one button, server action `signIn("42-school", { redirectTo: "/" })`), `/denied` (the wrong-campus copy and a Sign out button), and make `/` redirect to `/signin` when `requireSession()` is null.
- [ ] **Step 4:** Run `npm test -- auth-rules`. Expected: all pass.
- [ ] **Step 5: Owner action, then manual check.** Ask the owner to open intra → Settings → API → "42 KL Data Explorer" and set Redirect URI to exactly `http://localhost:3000/api/auth/callback/42-school` (replacing `http://localhost:8080/callback.`). Then `npm run dev`, open `http://localhost:3000`: expect redirect to `/signin`; click the button; approve on intra; expect to land on `/` showing `Signed in as johiew`; Sign out returns to `/signin`. In the browser devtools, confirm no response body or page script contains the access token.
- [ ] **Step 6: Commit.** `git commit -m "feat: sign in with 42, KL accounts only"`.

---

### Task 5: Read routes

**Files:**
- Create: `src/lib/ft/trim.ts`, `src/lib/api.ts`, `src/app/api/locations/route.ts`, `src/app/api/upcoming/route.ts`, `src/app/api/me/route.ts`, `src/app/api/users/[login]/route.ts`
- Test: `tests/trim.test.ts`, `tests/routes-read.test.ts`, `tests/fixtures/{locations,events,exams,user-full,user-bare}.json`

**Interfaces:**
- Consumes: `ft`, `cached`, `invalidate`, `FtError`, `messageFor`, `requireSession`, `pickCursus`, `splitProjects`, `cleanLogin`.
- Produces from `trim.ts`: `toOccupants(raw: unknown[]): Occupant[]`, `toUpcoming(events: unknown[], exams: unknown[]): UpcomingItem[]` (sorted by `beginAt` ascending), `toMe(user: unknown, registeredEventIds: number[], registeredExamIds: number[]): Me`, `toProfile(user: unknown): Profile`.
- Produces from `api.ts`: `guarded<T>(handler: (s: { userId: number; login: string }) => Promise<Envelope<T> | T>): Promise<Response>`: returns 401 `ApiError` kind `session` with no session; maps `FtError` kinds to status `secret`→500, `notfound`→404, `ratelimit`→503, `upstream`/`network`→502, `refused`→409, body `ApiError` with `messageFor`.
- Routes (all `GET`, all through `guarded`, all return `Envelope<…>`):
  - `/api/locations` → `Envelope<Occupant[]>`; `cached("locations", 30_000, …)`; source `ft.getAll("/campus/34/locations", { "filter[active]": "true" })`.
  - `/api/upcoming` → `Envelope<UpcomingItem[]>`; `cached("upcoming", 600_000, …)`; sources `/campus/34/events` and `/campus/34/exams`, each with `filter[future]=true`.
  - `/api/me` → `Envelope<Me>`; `cached("me:" + login, 600_000, …)`; sources `ft.get("/users/" + login)`, then with the upcoming event ids (from the upcoming cache) `ft.get("/users/{id}/events_users", { "filter[event_id]": ids.join(",") })` (skip the call when there are no upcoming events) and `ft.get("/users/{id}/exams", { "filter[future]": "true" })`.
  - `/api/users/[login]` → `Envelope<Profile>`; `cleanLogin` first, null → 404 with the unknown-login copy using the raw input; `cached("user:" + login, 600_000, …)`.

- [ ] **Step 1: Write fixtures.** Hand-write small JSON in 42's shape with invented people only. `user-full.json`: login `alice`, `usual_full_name` "Alice Tan", email, `image.versions.small` and `image.link`, `correction_point` 10, `wallet` 175, `location` "u82z05s02", two `cursus_users` (id 9, and id 21 with level 3.05, grade "Cadet", `blackholed_at` "2027-04-20T00:42:00.000Z", three skills), four `projects_users` (passed, failed, in_progress, parent). `user-bare.json`: login `bob`, `usual_full_name` null, `displayname` "Bob Lee", `image: { link: null, versions: {} }`, `location` null, one `cursus_users` with id 9 and empty skills, no projects. `locations.json`: three sessions, one on host `u99z01s01`, one with `user.image.versions.small` missing.
- [ ] **Step 2: Write the failing tests.**

```ts
// tests/trim.test.ts
test("toOccupants keeps host, login, small photo and start time; missing photo → null")
test("toUpcoming merges events and exams, soonest first, tagging kind")
test("toMe on a full user", () => expect(toMe(full, [46174], [])).toMatchObject({ login: "alice", fullName: "Alice Tan", level: 3.05, grade: "Cadet", cursusName: "42cursus", blackholedAt: "2027-04-20T00:42:00.000Z", evalPoints: 10, wallet: 175, host: "u82z05s02", registeredEventIds: [46174] }));
test("toMe on a bare user falls back", () => expect(toMe(bare, [], [])).toMatchObject({ fullName: "Bob Lee", photo: null, level: expect.any(Number), cursusName: "C Piscine", blackholedAt: null, inProgress: [], host: null }));
test("toProfile lists skills highest first and never includes phone", () => { const p = toProfile(full); expect(p.skills.map(s => s.level)).toEqual([...p.skills.map(s => s.level)].sort((a, b) => b - a)); expect(JSON.stringify(p)).not.toMatch(/phone/i); });
test("toProfile on a bare user: empty skills, empty finished, cursus name shown")
```

```ts
// tests/routes-read.test.ts — vi.mock "@/lib/session" and "@/lib/ft"; call the exported GET directly
test("no session → 401 with the session copy")                       // every one of the four routes
test("locations returns an Envelope of Occupant[] and hits 42 once for two calls inside 30 s")
test("users/[login]: 'ALICE ' is cleaned to 'alice' before calling 42")
test("users/[login]: 42 404 → 404 { error: { kind: 'notfound', message: \"No student with the login 'zzz'\" } }")
test("users/[login]: '../x' → 404 without calling 42")
test("secret error → 500 with the exact secret copy")                // Review Focus 1
test("42 down with cached data → 200 with stale: true")
test("42 down with nothing cached → 502 with the unreachable copy")
test("me: with no upcoming events, events_users is not requested")
```

- [ ] **Step 3:** Run `npm test -- trim routes-read`. Expected: FAIL.
- [ ] **Step 4:** Implement `trim.ts`, `api.ts` and the four routes. `fullName` = `usual_full_name ?? displayname ?? login`. `photo` = `image.versions.small ?? image.link ?? null`. Each route file sets `export const dynamic = "force-dynamic"`.
- [ ] **Step 5:** Run `npm test`. Expected: all pass.
- [ ] **Step 6: Live check.** `npm run dev`, sign in, open `/api/locations`, `/api/upcoming`, `/api/me`, `/api/users/johiew`, `/api/users/zzzz-not-a-login` in the browser. Expected: envelopes with real data; the last returns the unknown-login error. Sign out and reload one: 401.
- [ ] **Step 7: Commit.** `git commit -m "feat: read routes for locations, upcoming, me and profiles"`.

---

### Task 6: Register / unregister route

**Files:**
- Create: `src/app/api/events/[id]/register/route.ts`
- Test: `tests/routes-register.test.ts`

**Interfaces:**
- Consumes: `guarded`, `getUserAccessToken`, `ft.get`, `ft.asUser`, `invalidate`.
- Produces: `POST /api/events/{id}/register` → 201 `{ registered: true }`; `DELETE` → 200 `{ registered: false }`. Errors as `ApiError`.
- Decision on `prohibition_of_cancellation`: it is `null` on current KL events, so the Unregister button is always offered and 42's own refusal message is shown if it refuses.

- [ ] **Step 1: Write the failing tests** (mock session, `getUserAccessToken`, and `ft`):

```ts
test("POST sends events_user[event_id] and events_user[user_id] from the session, with the user's token")  // body user id is the session's, even if the request JSON carries another
test("POST success invalidates 'me:<login>' and returns 201")
test("POST when 42 answers 422 'already registered' → 409 kind refused with 42's message")
test("DELETE looks up the events_user id with filter[event_id] then deletes /events_users/<that id>")
test("DELETE when the lookup is empty → 404 with message 'You are not registered for this event.' and no delete call")
test("no personal token (refresh failed) → 401 with the session copy, no 42 call")
test("non-numeric id → 404, no 42 call")
```

- [ ] **Step 2:** Run `npm test -- routes-register`. Expected: FAIL.
- [ ] **Step 3:** Implement the route. POST: `ft.asUser(token).post("/events_users", { "events_user[event_id]": id, "events_user[user_id]": String(userId) })`. DELETE: `ft.get("/users/" + userId + "/events_users", { "filter[event_id]": id })`, then `ft.asUser(token).delete("/events_users/" + found.id)`. Both call `invalidate("me:" + login)` on success.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5: Commit.** `git commit -m "feat: register and unregister for events as the signed-in user"`. (The live check happens through the UI in Task 7, with the owner's consent, on event 46174 or the next upcoming event.)

---

### Task 7: Dashboard view

**Files:**
- Create: `src/components/usePolling.ts`, `MeCard.tsx`, `Upcoming.tsx`, `ClusterMap.tsx`, `SearchBox.tsx`
- Modify: `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`
- Test: `tests/upcoming-view.test.ts`, `tests/map-view.test.ts`

**Interfaces:**
- Consumes: the four GET routes, the register route, `FLOORS`, `floorOfHost`, `countByFloor`, `unmapped`, `weekGroup`, `formatWhen`, `daysUntil`, `minutesAgo`, `cleanLogin`.
- Produces: `usePolling<T>(url: string, everyMs: number): { env: Envelope<T> | null; error: ApiError["error"] | null; reload: () => void }` (pauses while `document.hidden`, reloads on becoming visible, keeps the last `env` when a later poll fails). Two pure helpers exported for tests: from `Upcoming.tsx`, `groupUpcoming(items: UpcomingItem[], now: Date): { this: UpcomingItem[]; next: UpcomingItem[]; later: UpcomingItem[] }`; from `ClusterMap.tsx`, `defaultFloor(myHost: string | null): FloorId` and `seatsWithOccupants(floor: Floor, occ: Occupant[]): { seat: Seat; occupants: Occupant[] }[]`.

- [ ] **Step 1: Write the failing tests.**

```ts
// tests/upcoming-view.test.ts
test("groupUpcoming buckets by KL week and keeps time order inside each bucket")
test("an exam and an event at the same time both appear")
// tests/map-view.test.ts
test("defaultFloor: my host's floor, else GF", () => { expect(defaultFloor("u90z06s01")).toBe("3F"); expect(defaultFloor(null)).toBe("GF"); expect(defaultFloor("u99z01s01")).toBe("GF"); });
test("seatsWithOccupants returns every seat of the floor, with occupants attached only where the host matches")
test("two sessions on one host are both attached to that seat")
```

- [ ] **Step 2:** Run `npm test -- upcoming-view map-view`. Expected: FAIL.
- [ ] **Step 3: Build the view.** `page.tsx` is a server component that redirects to `/signin` without a session and renders a client `Dashboard` with `login`. Polling: locations 30 000 ms; upcoming and me 600 000 ms.
  - **MeCard:** photo (initials circle when `photo` is null); `fullName` at normal size; `login` smaller and muted; `Level <level to 2 dp> · <grade>`; blackhole line `Blackhole in <N> days (<D Mon YYYY>)` or `No blackhole`; `<inProgress joined> in progress` when not empty; `Eval pts <n> · Wallet <n> ₳`. The whole card links to `/u/<login>`. Sign out link in the header.
  - **Upcoming:** compact list, one line per item: `formatWhen` in bold, a marker (exam vs event), name, location. `Registered` mark when the id is in `registeredEventIds` / `registeredExamIds`. Events get a small `Register` or `Unregister` button; Unregister first asks `Unregister from <name>?` via `confirm`. While a request is in flight the button is disabled (double-click guard). On success, `reload()` me; on error show the error message under that row. Exams get an `Open on intra` link instead of a button; the target is `https://profile.intra.42.fr/` unless the owner confirms a direct exam page address during the manual check. Empty `this`/`next` groups show the empty-week copy; `later` is hidden when empty.
  - **ClusterMap:** tabs `GF · <n>`, `1F · <n>`, `2F · <n>`, `3F · <n>`; right side `<total> in clusters now · updated <N>s ago`. One `<svg viewBox="0 0 500 300">` per selected floor: walls and labels from the layout; each seat a 16×20 rect with its `rotate(a cx cy)` transform when present; a taken seat shows the photo (`preserveAspectRatio="xMidYMid slice"`) with a `<title>` of the login, wrapped in a link to `/u/<login>`; a ring on the seat whose occupant is the signed-in login. Below the map: `Not on map: <login> @ <host>` for each `unmapped` occupant. The selected tab starts at `defaultFloor(me.host)` once `me` loads and is not changed by later polls.
  - **SearchBox:** a form with one input and a button. On submit, `cleanLogin`; null → show the unknown-login copy with the raw text; otherwise `fetch("/api/users/" + login)`: 200 → `router.push("/u/" + login)`; 404 → show the unknown-login copy; other errors → that error's message. Placed between the top row and the map.
  - **Stale and errors:** each card shows `data from <N>m ago` when `env.stale`; a card with no `env` and an `error` shows that message alone. A `session` error anywhere redirects to `/signin`.
  - **Layout CSS:** CSS grid; top row two equal columns (Me, Upcoming), then Search, then Map full width; one breakpoint at `max-width: 720px` switching to a single column; the SVG is `width: 100%; height: auto`; no element may cause horizontal scroll at 360 px wide. Light and dark via `prefers-color-scheme`.
- [ ] **Step 4:** Run `npm test` then `npm run build`. Expected: all pass, build succeeds.
- [ ] **Step 5: Manual check** with `npm run dev`, signed in as the owner: (a) name, login, level, blackhole date match intra; (b) Upcoming shows the next exam and event in KL time; (c) with the owner's go-ahead, click Unregister then Register on one event and confirm on intra that the state matches each time; (d) the map's occupied seats match `https://meta.intra.42.fr/clusters` on each floor; (e) at 360 px wide (devtools device toolbar) everything stacks with no sideways scroll; (f) stop the network (devtools → Offline): cards keep their data and show the stale note, nothing goes blank; (g) put a wrong `FT_SECRET` in `.env`, restart: every card shows the secret copy; restore it.
- [ ] **Step 6: Commit.** `git commit -m "feat: dashboard with me card, upcoming events, search and live cluster map"`.

---

### Task 8: Profile view and wrap-up

**Files:**
- Create: `src/app/u/[login]/page.tsx`, `src/components/ProfileView.tsx`
- Modify: `README.md`
- Test: `tests/profile-view.test.ts`

**Interfaces:**
- Consumes: `/api/users/[login]`, `skillPercent`, `Profile`.
- Produces: exported pure helper `skillRows(skills: Profile["skills"]): { name: string; levelText: string; percent: number }[]` (`levelText` is the level to two decimals).

- [ ] **Step 1: Write the failing test.**

```ts
test("skillRows formats level and percent", () => expect(skillRows([{ name: "Rigor", level: 2.57 }, { name: "Unix", level: 1.3599999999999999 }])).toEqual([{ name: "Rigor", levelText: "2.57", percent: 57 }, { name: "Unix", levelText: "1.36", percent: 36 }]));
test("skillRows on an empty list is empty")
```

- [ ] **Step 2:** Run `npm test -- profile-view`. Expected: FAIL.
- [ ] **Step 3: Build the view.** `page.tsx` redirects to `/signin` without a session, then renders client `ProfileView` with the login from the URL (run through `cleanLogin`; null → the unknown-login copy and the Back link). `ProfileView` fetches `/api/users/<login>` once.
  - Top: `← Back` link to `/` (first thing on the page).
  - Header: photo; `fullName`; then `login · email` muted; then `Level <2 dp> (<cursusName>)`, `host` or `Not at a cluster`, `Wallet <n> ₳`, `Eval pts <n>`; a link `Open on intra` to `https://profile.intra.42.fr/users/<login>`.
  - Skills: one row per `skillRows` entry: name, `levelText`, a bar filled to `percent`%, and the text `<percent>%`. Empty → `No skills yet`.
  - Projects: `In progress: <names>` when not empty; then every finished project: `✓` or `✗`, name, mark (`–` when null), with passed and failed visibly different and not by colour alone. Empty → `No finished projects yet`.
  - Errors: 404 → the unknown-login copy; others → their message, each with the Back link still present. Same single-column behaviour below 720 px.
- [ ] **Step 4:** Run `npm test`, `npm run lint`, `npm run build`. Expected: all pass.
- [ ] **Step 5: Manual check.** Search `johiew` from the dashboard → profile shows 6 skills with bars, 3 failed and 32 passed projects (numbers as of 2026-12-07; they may have grown). Back returns to the dashboard; the browser back button does too. Search `zzzz-not-a-login` → the unknown-login copy beside the box. Open `/u/zzzz-not-a-login` directly → the copy with a Back link. Click a photo on the map → that student's profile. Check at 360 px wide.
- [ ] **Step 6: README.** Write `README.md`: what the app is; setup (`cp .env.example .env`, where `FT_UID` / `FT_SECRET` come from on intra, `openssl rand -base64 33` for `AUTH_SECRET`, the redirect URI `http://localhost:3000/api/auth/callback/42-school`, scopes `public profile`); `npm run dev`; `npm test`; **"When the secret expires"** (regenerate on intra, replace `FT_SECRET` in `.env`, restart); a table mapping each Swifty Companion requirement to where it is met, with the mobile requirement listed as deliberately not met; and a line for each library used and why (Next.js, Auth.js, Vitest).
- [ ] **Step 7: Final secret sweep and commit.** `git grep -n "s-s4t2ud"` must print nothing (that prefix marks a 42 app secret); `git ls-files | grep -E "^(\.env$|reference/|\.superpowers/)"` must print nothing. Then `git commit -m "feat: student profile view and README"`.
- [ ] **Step 8: Remind the owner** to regenerate the app secret on intra (the current one was pasted into a chat) and update `.env`.
