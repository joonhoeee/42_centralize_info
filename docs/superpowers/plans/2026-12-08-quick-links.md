# Quick Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A column of new-tab quick links (Intra, then Wordle, Krillion, Contexto under "Games") on the left of the dashboard.

**Architecture:** One list file holds the links. A `QuickLinks` component draws it. The dashboard page wraps `QuickLinks` and the existing `Dashboard` in a two-column grid, and the page's maximum width grows by the column's width so the cards keep their size.

**Tech Stack:** Next.js 15, React 19, TypeScript, plain CSS in `src/app/globals.css`, Vitest with `renderToStaticMarkup`.

**Spec:** `docs/superpowers/specs/2026-12-08-quick-links-design.md`

## Global Constraints

- Addresses, verbatim: Intra `https://profile.intra.42.fr/`; Wordle `https://www.nytimes.com/games/wordle/index.html`; Krillion `https://krillion.io/`; Contexto `https://contexto.me/en/`. Order: Intra, Wordle, Krillion, Contexto.
- Every link has `target="_blank"` and `rel="noopener noreferrer"`.
- Dashboard page only. No logos. No new dependencies. No requests to 42.
- A dev server runs from this folder: do not run `npm run build`.
- Three files hold an uncommitted seat fix (`scripts/layout-from-locatepeer.mjs`, `src/data/cluster-layout.json`, `tests/layout.test.ts`): never stage them.

## Review Focus

1. **Cards narrower on a laptop.** The page's maximum width must grow by the column plus the gap (1100 → 1272px). Checked by reading the CSS and by eye.
2. **Phone width.** One wrapping row under the header, no sideways scroll, no "Games" heading. Checked by eye.
3. **A link that takes over the dashboard tab.** Pinned by the `target` / `rel` test.
4. **A link added to the list with an unknown group.** The type allows only `main` and `games`; pinned by typecheck.
5. **Keyboard use.** Links are real `<a>` elements inside a labelled `<nav>`; pinned by the markup test.

---

### Task 1: The list, the column, and the page layout

**Files:**
- Create: `src/lib/links.ts`, `src/components/QuickLinks.tsx`, `tests/quick-links.test.ts`
- Modify: `src/app/page.tsx`, `src/app/globals.css`, `README.md` (one bullet)

**Interfaces (produced):**
```ts
// src/lib/links.ts
export type QuickLink = { label: string; href: string; group: "main" | "games" };
export const QUICK_LINKS: QuickLink[];
// src/components/QuickLinks.tsx
export function QuickLinks(): React.ReactElement;
```

- [ ] **Step 1: Write the failing tests** (`tests/quick-links.test.ts`)

```ts
test("the list: intra first, then the three games, with the agreed addresses", () => {
  expect(QUICK_LINKS).toEqual([
    { label: "Intra", href: "https://profile.intra.42.fr/", group: "main" },
    { label: "Wordle", href: "https://www.nytimes.com/games/wordle/index.html", group: "games" },
    { label: "Krillion", href: "https://krillion.io/", group: "games" },
    { label: "Contexto", href: "https://contexto.me/en/", group: "games" },
  ]);
});

test("every link opens in a new tab and cannot reach back into the dashboard", () => {
  const out = renderToStaticMarkup(createElement(QuickLinks));
  for (const l of QUICK_LINKS) expect(out).toContain(`<a href="${l.href}" target="_blank" rel="noopener noreferrer"`);
  expect(out.match(/<a /g)).toHaveLength(QUICK_LINKS.length);
});

test("a labelled nav, with the Games heading between Intra and Wordle", () => {
  const out = renderToStaticMarkup(createElement(QuickLinks));
  expect(out).toContain('<nav class="links" aria-label="Quick links">');
  expect(out.indexOf("Intra")).toBeLessThan(out.indexOf("Games"));
  expect(out.indexOf("Games")).toBeLessThan(out.indexOf("Wordle"));
  expect(out.indexOf("Wordle")).toBeLessThan(out.indexOf("Krillion"));
  expect(out.indexOf("Krillion")).toBeLessThan(out.indexOf("Contexto"));
});
```

- [ ] **Step 2: Run to see them fail** — `npm test -- tests/quick-links.test.ts` → FAIL (modules not found).

- [ ] **Step 3: Implement**

- `links.ts`: the list above, with a comment that adding a link is one line.
- `QuickLinks.tsx`: `<nav class="links" aria-label="Quick links">`; the `main` links, then `<h2>Games</h2>`, then the `games` links. Each link: label in a `<span>`, then `↗` in an `aria-hidden` span. No hooks, no `"use client"`.
- `page.tsx`: `<main className="with-links">`; after the header, `<div className="page-body"><QuickLinks /><Dashboard /></div>`.
- `globals.css`: `.with-links { max-width: 1272px }`; `.page-body` a grid `160px minmax(0, 1fr)`, gap 12px, `align-items: start`; `.links` a sticky column (`top: 12px`), 6px gap; `.links a` outlined like the page's buttons, flex with space between, no underline; `.links h2` a little top margin. At `max-width: 900px`: one column, `.links` a wrapping row and not sticky, `.links h2` hidden.
- `README.md`: one bullet for the quick links.

- [ ] **Step 4: Verify** — `npm test && npm run typecheck && npm run lint` all pass.

- [ ] **Step 5: Look** — on the dev server (`http://localhost:3000/`, needs the owner signed in): column at the left, cards as wide as before, each link opens a new tab, row under the header at phone width, dark theme. If you cannot sign in, list these for the owner.

- [ ] **Step 6: Commit**

```bash
git add src/lib/links.ts src/components/QuickLinks.tsx tests/quick-links.test.ts src/app/page.tsx src/app/globals.css README.md
git commit -m "feat: quick links to intra and daily games on the left of the dashboard"
```
