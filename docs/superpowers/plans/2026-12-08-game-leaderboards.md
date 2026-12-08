# Game Leaderboards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/leaderboard` page where signed-in students paste a game's share text and see a daily board per game.

**Architecture:** Pure functions read share texts and rank rows (`src/lib/games/`). A small `ScoreStore` interface hides the database; its one real implementation uses Neon Postgres and creates its table on first use. One route reads and posts; one client component draws the page.

**Tech Stack:** Next.js 15, TypeScript, Vitest, `@neondatabase/serverless`, Neon through the Vercel Marketplace.

**Spec:** `docs/superpowers/specs/2026-12-08-game-leaderboards-design.md`

## Global Constraints

- The login is taken from the session, never from the request.
- One entry per (game, puzzle, login); the first post stands.
- Share-text shapes: `Wordle 1,234 3/6` (`X/6` failed, trailing `*` hard); `Krillion #57 🦐 8421`; `I played contexto.me #812 and got it in 45 guesses.` (optional `and 2 hints`; `but I gave up in …`). Krillion `⟲`, `∞`, `Shuffle` texts are refused.
- Ranking: Wordle and Contexto: solved first, fewer guesses, fewer hints, earlier post. Krillion: more points, earlier post. Equal scores share a rank.
- A paste is accepted only for today's puzzle number or one either side. Days are counted in Kuala Lumpur time. Wordle #0 was 2021-06-19. Krillion and Contexto take their calendar from the earliest post on record; with none on record any number is accepted.
- Pasted text is trimmed and at most 500 characters.
- No database configured or reachable: the leaderboard says so; nothing else on the site changes.
- No requests to 42. Do not run `npm run build` while the dev server is up.

## Review Focus

1. **Posting as someone else.** A `login` field in the POST body is ignored. Pinned in Task 2.
2. **Not a share text / wrong mode.** Refused with a plain message, nothing stored. Pinned in Task 1.
3. **Old puzzle.** Refused. Pinned in Task 2.
4. **Posting twice.** Second is refused, first stays. Pinned in Task 2.
5. **Database down.** 503 with the leaderboard's own message. Pinned in Task 2.

---

### Task 1: Reading share texts and ranking

**Files:** Create `src/lib/games/parse.ts`, `src/lib/games/rank.ts`, `tests/games-parse.test.ts`, `tests/games-rank.test.ts`.

**Interfaces (produced):**
```ts
export type Game = "wordle" | "krillion" | "contexto";
export const GAMES: { id: Game; label: string }[];
export type Score = { game: Game; puzzle: number; solved: boolean; value: number; hints: number; hard: boolean };
export function parseShare(text: string): { ok: true; score: Score } | { ok: false; message: string };
export type ScoreRow = Score & { login: string; postedAt: number };
export function rank(game: Game, rows: ScoreRow[]): (ScoreRow & { rank: number })[];
export function scoreLabel(row: Score): string;        // "3/6", "X/6", "8,421 pts", "45 guesses, 2 hints", "gave up after 60"
export function klDay(ms: number): number;             // whole days since 1970 in UTC+8
export function todaysPuzzle(game: Game, now: number, anchor: { puzzle: number; postedAt: number } | null): number | null;
```

- [ ] Tests first: each shape above parses to the exact `Score`; with a grid and a trailing link; refused: empty, prose, `Wordle 1,234 9/6`, Krillion `⟲` / `∞` / `Shuffle`, over 500 characters. Ranking order and shared ranks per game. `todaysPuzzle("wordle", Date.UTC(2024,2,15,4))` is 1000.
- [ ] Implement, `npm test`, commit `feat: read game share texts and rank scores`.

### Task 2: Store and route

**Files:** Create `src/lib/games/store.ts`, `src/app/api/leaderboard/route.ts`, `tests/routes-leaderboard.test.ts`. Modify `package.json` (`@neondatabase/serverless`), `.env.example`.

**Interfaces (produced):**
```ts
export type ScoreStore = {
  board(game: Game, puzzle: number): Promise<ScoreRow[]>;
  add(row: ScoreRow, text: string): Promise<"added" | "exists">;
  anchor(game: Game): Promise<{ puzzle: number; postedAt: number } | null>;  // earliest post
  latest(game: Game): Promise<number | null>;
};
export function scoreStore(): ScoreStore | null;       // null when DATABASE_URL is unset
// GET  /api/leaderboard?game=&puzzle=  → Board
// POST /api/leaderboard {text}          → 201 { game, puzzle } | 400/409 { error: { kind: "refused", message } }
export type Board = { game: Game; puzzle: number | null; today: number | null; entries: { rank: number; login: string; label: string; hard: boolean; mine: boolean }[] };
```

- [ ] Tests first, with a fake in-memory store mocked in for `scoreStore`: no session 401; GET defaults to today's puzzle (else the latest on record); POST stores under the session login even with `login` in the body; bad text 400; old puzzle 400; second post 409 and board unchanged; store `null` or throwing → 503 `"The leaderboard is unavailable right now."`.
- [ ] Implement, `npm test && npm run typecheck && npm run lint`, commit `feat: leaderboard store and route`.

### Task 3: The page and the link

**Files:** Create `src/app/leaderboard/page.tsx`, `src/components/LeaderboardView.tsx`, `tests/leaderboard-view.test.ts`. Modify `src/components/QuickLinks.tsx`, `tests/quick-links.test.ts`, `src/app/globals.css`, `README.md`.

- [ ] Tests first: the board renders rank, login linking to `/u/<login>`, label, own row marked; empty board says "Nobody has posted today yet."; quick links contain an in-site `href="/leaderboard"` without `target`.
- [ ] Implement: tabs per game, paste box + Post, result message, earlier / later, ← Back. Checks, commit `feat: leaderboard page and quick link`.

### Task 4: Database and deploy

- [ ] Owner accepts Neon's marketplace terms; `vercel install neon` (Singapore, production + development); confirm `DATABASE_URL` is listed.
- [ ] Post one score per game against the real database from the local dev server.
- [ ] Ask the owner, then `vercel deploy --prod`; smoke test `/leaderboard` redirects to sign-in and `/api/leaderboard` answers 401 signed out.
