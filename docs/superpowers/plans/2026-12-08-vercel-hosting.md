# Vercel Hosting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the dashboard on Vercel so any 42KL student can use it, with the hosted copies sharing what they fetch from 42.

**Architecture:** `cached()` in `src/lib/ft/cache.ts` gains a second layer behind its in-memory maps: a small `SharedCache` interface, implemented on Vercel by the Runtime Cache (`getCache()` from `@vercel/functions`) and absent everywhere else. Project settings live in `vercel.json` and `.vercelignore`. The deploy is made from this folder with the Vercel CLI.

**Tech Stack:** Next.js 15, TypeScript, Vitest, `@vercel/functions`, Vercel CLI 68.

**Spec:** `docs/superpowers/specs/2026-12-08-vercel-hosting-design.md`

## Global Constraints

- Local `npm run dev` and `npm test` need no Vercel account and behave as today.
- A shared-cache failure never becomes a page error: fall back to memory-only behaviour.
- Secrets are never printed, committed or logged. `FT_UID` / `FT_SECRET` go from `.env` to Vercel through a pipe; `AUTH_SECRET` for the hosted site is newly generated.
- Environment variables are set for Production only.
- Region `sin1`. Project name `42kl-dashboard` (nearest free name if taken; the owner confirms a different name).
- Not uploaded: `.env*`, `docs/`, `reference/`, `tests/`, `scripts/`, `*.pdf`, `.superpowers/`.
- The first production deploy happens only after the owner says yes in the conversation.
- The dev server must be stopped before any `npm run build` and restarted after (delete `.next` in between).
- Only new dependency: `@vercel/functions`.

## Review Focus

1. **The shared cache is down or slow.** Reads and writes that throw are swallowed; the answer comes from memory or from 42. Pinned in Task 1.
2. **A copy that never fetched, while 42 is down.** It serves the shared entry marked stale instead of an error. Pinned in Task 1.
3. **Registering for an event on one copy, reading on another.** `invalidate` removes the shared entry so the other copy does not serve the old "Registered" state for 10 minutes. Pinned in Task 1 (shared delete is called).
4. **Two requests for the same key at once on one copy.** Still one load (the existing in-flight sharing). Existing test must keep passing.
5. **An entry written by an older version of the code.** A shared value without the expected shape is treated as a miss. Pinned in Task 1.

---

### Task 1: The shared cache layer

**Files:**
- Modify: `src/lib/ft/cache.ts`, `src/lib/ft/client.ts` (hourly budget from env), `package.json` (dependency)
- Create: `src/lib/ft/shared-cache.ts`
- Test: `tests/cache.test.ts`, `tests/shared-cache.test.ts` (new)

**Interfaces (produced):**
```ts
// src/lib/ft/shared-cache.ts
export type SharedEntry = { data: unknown; fetchedAt: number };
export type SharedCache = {
  get(key: string): Promise<SharedEntry | null>;   // never throws; bad shape → null
  set(key: string, entry: SharedEntry, keepSeconds: number): Promise<void>; // never throws
  delete(key: string): Promise<void>;              // never throws
};
/** The Runtime Cache when running on Vercel (process.env.VERCEL is set), otherwise null. */
export function sharedCache(): SharedCache | null;
/** Wraps any store with the key prefix "42kl:" and the never-throws / shape-check rules. For tests and for sharedCache(). */
export function guarded(store: { get(k: string): Promise<unknown>; set(k: string, v: unknown, o: { ttl: number }): Promise<void>; delete(k: string): Promise<void> }): SharedCache;

// src/lib/ft/cache.ts — signature unchanged for callers
export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, now?: () => number, shared?: SharedCache | null): Promise<Envelope<T>>;
export function invalidate(key: string, shared?: SharedCache | null): void;
```
`shared` defaults to `sharedCache()`. Shared entries are kept for `max(ttl × 6, 1 hour)`, capped at 2 days.

- [ ] **Step 1: Failing tests**

`tests/shared-cache.test.ts` — with a fake store (a `Map` with spies):
```ts
test("keys are prefixed and round-trip", …)            // set("me:a") stores under "42kl:me:a"; get returns the entry
test("a value of the wrong shape is a miss", …)        // store holds "x" or { data: 1 } → get() resolves null
test("a store that throws never throws out", …)        // get → null, set/delete resolve
test("off Vercel there is no shared cache", …)         // sharedCache() === null when VERCEL is unset
```
`tests/cache.test.ts` — add, passing a fake `SharedCache` as the 5th argument:
```ts
test("memory miss + fresh shared hit: no load, shared fetchedAt is reported", …)
test("memory miss + shared hit older than ttl: loads, and writes the new value to shared", …)
test("a successful load is written to shared with its fetchedAt", …)
test("load fails with nothing in memory: the old shared entry is served stale with the reason", …)
test("load fails and shared is empty: the error is thrown, as today", …)
test("invalidate also deletes the shared entry", …)
test("with shared = null everything behaves as before", …)   // the existing tests already cover this; keep them unchanged
```
Each asserts the returned envelope (`data`, `fetchedAt`, `stale`, `staleReason`) and the number of `load` calls.

- [ ] **Step 2: Run to see them fail** — `npm test -- tests/cache.test.ts tests/shared-cache.test.ts`.

- [ ] **Step 3: Implement**

- `npm install @vercel/functions`.
- `shared-cache.ts` as in Interfaces. `sharedCache()` builds the guarded Runtime Cache once and reuses it.
- `cache.ts`: in `cached()`, after the memory checks and before starting a load, look in `shared` (inside the same in-flight promise, so concurrent callers share the lookup). Fresh → store in memory, return. Otherwise load; on success write memory and shared; on failure fall back to memory, then to the shared entry (stale), then throw. `invalidate` also calls `shared.delete`, without waiting.
- `client.ts`: `DEFAULT_HOURLY_BUDGET` is read from `FT_HOURLY_BUDGET` when set (a positive integer), else 1000.

- [ ] **Step 4: Verify** — `npm test && npm run typecheck && npm run lint` all pass.

- [ ] **Step 5: Commit** — `feat: share fetched 42 data between hosted copies through Vercel's Runtime Cache` (files above plus `package-lock.json`).

---

### Task 2: Project settings and docs

**Files:**
- Create: `vercel.json`, `.vercelignore`
- Modify: `README.md` (a "Deploying to Vercel" section), `.env.example` (`FT_HOURLY_BUDGET`)
- Commit separately first: the seat fix (`scripts/layout-from-locatepeer.mjs`, `src/data/cluster-layout.json`, `tests/layout.test.ts`)

- [ ] **Step 1:** Commit the seat fix: `fix: u81z08s03 and u81z08s04 trade places on the map`.
- [ ] **Step 2:** `vercel.json`: `{ "$schema": "https://openapi.vercel.sh/vercel.json", "regions": ["sin1"] }`. Check Vercel's current default function time limit with `vercel docs search`; if it is under 60 seconds, add `export const maxDuration = 60` to `src/app/api/search/route.ts`.
- [ ] **Step 3:** `.vercelignore` with the list in Global Constraints.
- [ ] **Step 4:** README section: what is needed (the three secrets, the redirect address on intra), `vercel deploy --prod`, and that the hosted and local sites share one 42 app and its limit.
- [ ] **Step 5:** `npm test && npm run typecheck && npm run lint`; commit `chore: Vercel project settings and deploy notes`.

---

### Task 3: Deploy

No code. Each step names its check.

- [ ] **Step 1: Local production build.** Stop the dev server, `rm -rf .next`, `npm run build` (must succeed), `rm -rf .next`, restart the dev server and confirm `/api/auth/providers` answers 200.
- [ ] **Step 2: Create and link the project.** `vercel link --yes --project 42kl-dashboard` (creates it under team `joonhoeee`). Confirm `.vercel/` is git-ignored.
- [ ] **Step 3: Secrets.** For Production: `FT_UID` and `FT_SECRET` piped from `.env` into `vercel env add`; `AUTH_SECRET` from `openssl rand -base64 33`; `FT_HOURLY_BUDGET=300`. Check with `vercel env ls` (names only).
- [ ] **Step 4: Ask the owner**, naming the project, the address and what will be public. Then `vercel deploy --prod`.
- [ ] **Step 5: Smoke test without signing in.** `/signin` 200, `/` and `/map` redirect to sign-in, `/api/me` 401, `/api/auth/providers` lists the callback on the hosted address, `/floors/190-191GF.svg` 200, `/docs/…` and `/.env` 404.
- [ ] **Step 6: Hand over.** Give the owner the exact redirect address to add on intra and the spec's list of checks to run signed in.
