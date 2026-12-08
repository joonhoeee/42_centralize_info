# Black Hole Run Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An original maze-chase game at `/run` whose best score of the week appears on the leaderboard automatically.

**Architecture:** Pure game functions in `src/lib/run/engine.ts` and rules in `src/lib/run/rules.ts`. The weekly Neon store becomes one factory (`src/lib/weekly-store.ts`) used for `stack_scores` and a new `run_scores`. `POST /api/run/score`. The leaderboard route's weekly board serves both games. A client component draws the maze with page elements.

**Tech Stack:** Next.js 15, React 19, TypeScript, Vitest, `@neondatabase/serverless`.

**Spec:** `docs/superpowers/specs/2026-12-08-black-hole-run-design.md`

## Global Constraints

- Not Pac-Man: name "Black Hole Run", own 19 × 19 maze, a student, XP dots, coffees, black holes.
- Dot 10, coffee 50, black holes on one coffee 200 / 400 / 800. Three lives.
- Tick max(90, 180 − 15 × (round − 1)) ms. Coffee lasts max(15, 40 − 5 × (round − 1)) ticks.
- Black holes move when `ticks % 4 !== 0`; while a coffee lasts, when `ticks % 2 === 0`.
- Weeks as in `src/lib/stack/rules.ts` (`weekOf`). Login from the session only. Best per (week, login).
- `stack_scores` and what it holds are not altered. No database: the game plays and says the score was not saved.
- Do not run `npm run build` while the dev server is up.
- No server page imports a plain value from a `"use client"` file (see `tests/leaderboard-page.test.ts`).

## Review Focus

1. **Unreachable dot.** Every dot and coffee is reachable from the start. Task 1.
2. **Passing through.** A black hole and the student swapping tiles is a catch. Task 1.
3. **Impossible numbers.** Score above what the rounds reached can give, too few ticks, too fast: refused. Task 1 and 2.
4. **42 Stack still records.** Its route and board tests pass unchanged after the store refactor. Task 2.
5. **Game over is final.** No input or tick changes a finished game. Task 1.

---

### Task 1: Engine and rules
**Files:** `src/lib/run/engine.ts`, `src/lib/run/rules.ts`, `tests/run-engine.test.ts`, `tests/run-rules.test.ts`.
```ts
export type Dir = "up" | "down" | "left" | "right";
export type Run = { tiles: string[][]; player: { x: number; y: number; dir: Dir | null; want: Dir | null }; chasers: { x: number; y: number; dir: Dir | null; wait: number }[]; power: number; combo: number; score: number; lives: number; round: number; ticks: number; left: number; over: boolean; seed: number };
export function newRun(seed: number): Run; export function steer(g: Run, dir: Dir): Run; export function step(g: Run): Run;
export function tickMs(round: number): number; export const DOTS: number; export const COFFEES: number;
export type RunResult = { score: number; round: number; ticks: number; ms: number };
export function plausibleRun(r: unknown): r is RunResult;
```
- [ ] Tests, implement, commit `feat: Black Hole Run game rules`.

### Task 2: Store, routes, board
**Files:** `src/lib/weekly-store.ts`, `src/lib/stack/store.ts`, `src/lib/run/store.ts`, `src/app/api/run/score/route.ts`, `src/app/api/leaderboard/route.ts`, `src/lib/games/boards.ts`, `tests/routes-run.test.ts`.
- [ ] Tests with a fake store, implement, commit `feat: record Black Hole Run scores and show the weekly board`.

### Task 3: Page, card, link
**Files:** `src/app/run/page.tsx`, `src/components/RunGame.tsx`, `LeaderboardView.tsx`, `QuickLinks.tsx`, `globals.css`, `README.md`, tests.
- [ ] Build, checks, commit `feat: Black Hole Run page, leaderboard card and quick link`.

### Task 4: Real database and release
- [ ] Run both weekly stores against Neon with throwaway rows; merge to `main`; push; deploy; smoke test signed out.
