# 42 Stack Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An original falling-blocks game at `/stack` whose best score of the week appears on the leaderboard automatically.

**Architecture:** Pure game functions in `src/lib/stack/engine.ts`; week and plausibility rules in `src/lib/stack/rules.ts`; a `StackStore` over Neon in `src/lib/stack/store.ts`; `POST /api/stack/score`; the existing leaderboard route and page gain a `stack` board; a client component draws the well with page elements.

**Tech Stack:** Next.js 15, React 19, TypeScript, Vitest, `@neondatabase/serverless`.

**Spec:** `docs/superpowers/specs/2026-12-08-stack-game-design.md`

## Global Constraints

- Not Tetris: name "42 Stack", ten shapes (3, 4 and 5 squares), the dashboard's own look.
- Well 10 × 20. Rows at once 1/2/3/4 → 100/300/500/800 × level. Soft drop 1 a row, hard drop 2 a row. Level = 1 + rows ÷ 10. Fall time max(80, 800 − 60 × (level − 1)) ms.
- A week starts Monday 00:00 UTC (= Monday 08:00 GMT+8): `week = floor((ms − Date.UTC(1970,0,5)) / 7 days)`.
- The login comes from the session only. Best score per (week, login) is kept; `plays` counts every accepted game.
- No database: the game still plays and says the score could not be saved.
- Do not run `npm run build` while the dev server is up.

## Review Focus

1. **Impossible numbers.** Negative, fractional, more rows than the shapes could fill, a score above what those rows and drops can give, or faster than 60 ms a shape: refused. Task 1 and 2.
2. **Week boundary.** Sunday 23:59:59 UTC and Monday 00:00:00 UTC are different weeks. Task 1.
3. **A worse game after a better one.** Best stays, plays goes up. Task 2.
4. **Rotation at a wall.** The shape shifts sideways or does not rotate; it never overlaps. Task 1.
5. **Game over.** A shape that cannot enter ends the game and no further input changes the state. Task 1.

---

### Task 1: Engine and rules
**Files:** `src/lib/stack/engine.ts`, `src/lib/stack/rules.ts`, `tests/stack-engine.test.ts`, `tests/stack-rules.test.ts`.
```ts
export type Game = { board: number[][]; shape: number[][]; id: number; x: number; y: number; next: number; score: number; rows: number; level: number; placed: number; over: boolean; seed: number; bag: number[] };
export function newGame(seed: number): Game;
export function move(g: Game, dx: number): Game; export function rotate(g: Game): Game;
export function softDrop(g: Game): Game; export function hardDrop(g: Game): Game; export function tick(g: Game): Game;
export function fallMs(level: number): number; export function view(g: Game): number[][];
export function weekOf(ms: number): number; export function weekStart(week: number): number; export function weekTitle(week: number): string;
export type Result = { score: number; rows: number; placed: number; ms: number };
export function plausible(r: unknown): r is Result;
```
- [ ] Tests, implement, commit `feat: 42 Stack game rules`.

### Task 2: Store and routes
**Files:** `src/lib/stack/store.ts`, `src/app/api/stack/score/route.ts`, modify `src/app/api/leaderboard/route.ts`, `tests/routes-stack.test.ts`, `tests/routes-leaderboard.test.ts`.
```ts
export type StackRow = { login: string; score: number; rows: number; plays: number; at: number };
export type StackStore = { board(week: number): Promise<StackRow[]>; submit(week: number, login: string, r: Result, at: number): Promise<{ best: number; improved: boolean }> };
export function stackStore(): StackStore | null;
// POST /api/stack/score {score, rows, placed, ms} → 201 { week, best, improved } | 400 | 503
// GET /api/leaderboard?game=stack[&puzzle=<week>] → Board with title "Week of 7 Dec"
```
- [ ] Tests with a fake store, implement, commit `feat: record 42 Stack scores and show the weekly board`.

### Task 3: The game page
**Files:** `src/app/stack/page.tsx`, `src/components/StackGame.tsx`, modify `LeaderboardView.tsx`, `QuickLinks.tsx`, `globals.css`, `README.md`, tests for the view and links.
- [ ] Build, checks, commit `feat: 42 Stack page, leaderboard tab and quick link`.

### Task 4: Real database and deploy
- [ ] Run the store against Neon with a throwaway row; ask the owner; deploy; smoke test signed out.
