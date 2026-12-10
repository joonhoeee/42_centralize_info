# Project Intra Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every project name on the dashboard, profiles and Find Peers opens that project on intra in a new tab.

**Architecture:** 42's `project.slug` is carried from the raw API rows into the trimmed types (in-progress names become
`{ name, slug }` objects). Two URL helpers build the intra addresses, and one `ProjectName` component renders a link, or
plain text when there's no slug. The cache keys whose data shape changes get a version bump, so old cached entries are
never read back in the old shape.

**Tech Stack:** Next.js App Router, React, TypeScript, Vitest (`renderToStaticMarkup` for component tests).

**Spec:** `docs/superpowers/specs/2026-12-10-project-intra-links-design.md`

## Global Constraints

- Per-person page: `https://projects.intra.42.fr/<slug>/<login>`. General project page: `https://projects.intra.42.fr/projects/<slug>`.
- Links: `target="_blank" rel="noreferrer"`, like the app's other intra links.
- Never build a slug from a name. No slug → the name renders as plain text.
- Not linked: the exam "For:" lists in Upcoming/EventDetails, and the pass/fail trail cells in ProjectsCard.
- Never run `npm run build` (it breaks the running `next dev`). Verify with `npm test`, `npm run typecheck`, `npm run lint`.

## Review Focus

- **Nested links:** on the dashboard, `PersonSummary` sits inside `<Link className="me">` to your profile. An `<a>` inside an `<a>` is invalid and breaks hydration. Task 4 splits that link up. Test: no `<a` appears inside another `<a` in the rendered strip.
- **Old cached data without slugs:** the shared cache keeps entries for up to 48h. The keys are bumped (Task 1), so old payloads with `inProgress: string[]` are never rendered as objects (that would show blank names).
- **Login filter on Find Peers:** `filterPeers` rebuilds each group and must keep `slug`. Tested in Task 1.
- **Slugs with odd characters:** the slug and login are URL-encoded. Tested in Task 2.
- **Missing slug:** plain text, with no `href="undefined"`. Tested in Tasks 2 and 3.

---

### Task 1: Carry slugs through the data

**Files:**
- Modify: `src/lib/types.ts` (add `ProjectRef`; `FinishedProject`, `ProjectGroup`, `Me.inProgress`, `Profile.inProgress`, `PeerGroup`)
- Modify: `src/lib/profile.ts:4-46` (`RawProjectUser`, `splitProjects`)
- Modify: `src/lib/ft/trim.ts:152-171` (`RawCurrentProject`, `toPeers`)
- Modify: `src/lib/view.ts:138-144` (`filterPeers`)
- Modify: `src/app/api/me/route.ts:12` → key `me:v2:${login}`; `src/app/api/users/[login]/route.ts:17` → `user:v2:${login}`; `src/app/api/peers/route.ts:20` → `peers:v3`
- Modify: `tests/fixtures/user-full.json`: add a `"slug"` to each `project` (for example `"Libft"` → `"libft"`, `"ft_printf"` → `"ft_printf"`, `"A-Maze-ing"` → `"a-maze-ing"`)
- Test: `tests/profile.test.ts`, `tests/trim.test.ts`, `tests/peers.test.ts`
- Also commit the spec and this plan.

**Interfaces:**
- Produces:
  - `export type ProjectRef = { name: string; slug?: string }`
  - `FinishedProject = { name: string; slug?: string; mark: number | null; passed: boolean; markedAt: string | null }`
  - `ProjectGroup.inProgress: ProjectRef[]`, `Me.inProgress: ProjectRef[]`, `Profile.inProgress: ProjectRef[]`
  - `PeerGroup = { project: string; slug?: string; cadets: Peer[] }`
  - `RawProjectUser.project: { name: string; slug?: string }`
  - `splitProjects(list): { inProgress: ProjectRef[]; finished: FinishedProject[] }`

- [ ] **Step 1: Update the tests**

`tests/profile.test.ts`: the `p`/`pu` helpers take an optional slug and put it in `project: { name, slug }`. Existing
in-progress assertions move to objects, for example `expect(r.inProgress.map((x) => x.name)).toEqual(["doing", "waiting", "group"])`. Add:

```ts
test("splitProjects keeps 42's slug on in-progress and finished projects; none sent → none kept", () => {
  const row = (name: string, status: string, slug?: string) => ({ status, "validated?": true, final_mark: 100, marked_at: "2026-10-01T00:00:00Z", project: { name, slug } });
  const r = splitProjects([row("minishell", "in_progress", "42cursus-minishell"), row("Libft", "finished", "libft"), row("Old", "finished")]);
  expect(r.inProgress).toEqual([{ name: "minishell", slug: "42cursus-minishell" }]);
  expect(r.finished.map((f) => f.slug)).toEqual(["libft", undefined]);
});
```

`tests/trim.test.ts`: `inProgress: ["A-Maze-ing"]` → `inProgress: [{ name: "A-Maze-ing", slug: "a-maze-ing" }]` (lines 40 and 109).

`tests/peers.test.ts`: `pu` takes an optional slug (`project: { name: project, slug }`). Add:

```ts
test("each group keeps the project's slug, and filtering by login keeps it too", () => {
  const groups = toPeers(cadets, [{ ...pu(1, "minishell"), project: { name: "minishell", slug: "42cursus-minishell" } }]);
  expect(groups[0].slug).toBe("42cursus-minishell");
  expect(filterPeers(groups, groups[0].cadets[0].login)[0].slug).toBe("42cursus-minishell");
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/profile.test.ts tests/trim.test.ts tests/peers.test.ts`
Expected: FAIL. The in-progress values are strings, and `slug` is undefined.

- [ ] **Step 3: Implement**

`splitProjects`: in-progress maps to `{ name: p.project.name, slug: p.project.slug }`, and finished adds `slug: p.project.slug`.
`toPeers`: the group map is keyed by name as now, and also remembers the first slug seen for that name. The output is
`{ project, slug, cadets }`. `filterPeers`: `{ ...g, cadets: … }`. Bump the three cache keys listed above.

- [ ] **Step 4: Run the tests and typecheck**

Run: `npx vitest run tests/profile.test.ts tests/trim.test.ts tests/peers.test.ts && npm run typecheck`
Expected: the tests PASS. The typecheck reports errors only in `ProjectsCard.tsx`, `PersonSummary.tsx` and the tests that build
`inProgress: ["…"]` (`projects-view`, `pace-view`). Those are fixed in Tasks 3 and 4.

- [ ] **Step 5: Commit**

```bash
git add src/lib src/app/api tests/profile.test.ts tests/trim.test.ts tests/peers.test.ts tests/fixtures/user-full.json docs/superpowers
git commit -m "feat(projects): carry 42's project slug through profiles and peers"
```

### Task 2: URL helpers and `ProjectName`

**Files:**
- Create: `src/lib/intra.ts`
- Create: `src/components/ProjectName.tsx`
- Modify: `src/app/globals.css` (next to `.ptile-name`, about line 531)
- Test: `tests/intra.test.ts` (new)

**Interfaces:**
- Produces:
  - `projectPageUrl(slug: string): string` → `https://projects.intra.42.fr/projects/${encodeURIComponent(slug)}`
  - `userProjectUrl(slug: string, login: string): string` → `https://projects.intra.42.fr/${encodeURIComponent(slug)}/${encodeURIComponent(login)}`
  - `ProjectName({ name, slug, login }: { name: string; slug?: string; login?: string })`. With a slug it renders
    `<a className="project-link" href=… target="_blank" rel="noreferrer">{name}</a>`, pointing at the per-person URL when
    `login` is given and the general page otherwise. Without a slug it renders plain `{name}` as a fragment.

- [ ] **Step 1: Write the failing tests**

```ts
test("intra addresses: a person's page for a project, and the project's own page", () => {
  expect(userProjectUrl("42cursus-minishell", "alice")).toBe("https://projects.intra.42.fr/42cursus-minishell/alice");
  expect(projectPageUrl("libft")).toBe("https://projects.intra.42.fr/projects/libft");
  expect(projectPageUrl("a b/c")).toBe("https://projects.intra.42.fr/projects/a%20b%2Fc");
});
test("ProjectName links to the person's page in a new tab, to the project page with no login, and is plain text with no slug", () => {
  const draw = (props: object) => renderToStaticMarkup(createElement(ProjectName, props as never));
  expect(draw({ name: "Libft", slug: "libft", login: "alice" })).toBe('<a class="project-link" href="https://projects.intra.42.fr/libft/alice" target="_blank" rel="noreferrer">Libft</a>');
  expect(draw({ name: "Libft", slug: "libft" })).toContain('href="https://projects.intra.42.fr/projects/libft"');
  expect(draw({ name: "Libft" })).toBe("Libft");
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/intra.test.ts`. Expected: FAIL, because the modules aren't found.

- [ ] **Step 3: Implement both, plus CSS**

`.project-link { color: inherit; text-decoration: none; }` and
`.project-link:hover, .project-link:focus-visible { text-decoration: underline; text-underline-offset: 3px; }`.

- [ ] **Step 4: Run and see them pass**

Run: `npx vitest run tests/intra.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit**: `feat(projects): intra project URLs and a ProjectName link`

### Task 3: Project tiles link to the person's project page

**Files:**
- Modify: `src/components/ProjectsCard.tsx` (new `login` prop; tile names use `ProjectName`; in-progress keys use `p.name`)
- Modify: `src/components/Dashboard.tsx:43` → `login={me.env.data.login}`; `src/components/ProfileView.tsx:85` → `login={p.login}`
- Test: `tests/projects-view.test.ts`

**Interfaces:**
- Consumes: `ProjectName` (Task 2), `ProjectRef` (Task 1)
- Produces: `ProjectsCard({ groups, login }: { groups: ProjectGroup[]; login: string })`

- [ ] **Step 1: Update and add tests**

Fixture: `inProgress: [{ name: "minishell", slug: "42cursus-minishell" }]`, add `slug: "push_swap"` to push_swap and leave
ft_printf without one. Pass `login: "alice"` to every render. Add:

```ts
test("each tile's name opens that person's project page on intra; no slug → plain name; the trail stays unlinked", () => {
  const out = renderToStaticMarkup(createElement(ProjectsCard, { groups: [group], login: "alice" }));
  expect(out).toContain('href="https://projects.intra.42.fr/42cursus-minishell/alice"');
  expect(out).toContain('href="https://projects.intra.42.fr/push_swap/alice"');
  expect(out).toContain('<span class="ptile-name">ft_printf</span>');
  const trail = out.slice(out.indexOf('class="ptrail"'), out.indexOf("</ol>"));
  expect(trail).not.toContain("<a");
});
```

- [ ] **Step 2: Run and see it fail**: `npx vitest run tests/projects-view.test.ts`
- [ ] **Step 3: Implement.** The `title` on each `<li>` uses `p.name` as it does today.
- [ ] **Step 4: Run and see it pass**: `npx vitest run tests/projects-view.test.ts`
- [ ] **Step 5: Commit**: `feat(projects): project tiles open the intra project page`

### Task 4: The "in progress" line links, without nesting links

**Files:**
- Modify: `src/components/PersonSummary.tsx` (`Person.inProgress: ProjectRef[]`; new optional `profileHref`)
- Modify: `src/components/PaceCard.tsx:201-209` (`who` is always `<div className="me">`; the editable case passes `profileHref`)
- Modify: `src/app/globals.css:147` (`a.me:hover .name` → `.me a:hover .name`; add `.me a { text-decoration: none; }`)
- Test: `tests/pace-view.test.ts`

**Interfaces:**
- Consumes: `ProjectName`, `ProjectRef`
- Produces: `PersonSummary({ person, profileHref }: { person: Person; profileHref?: string })`. When `profileHref` is
  set, the avatar is wrapped in `<Link href={profileHref} tabIndex={-1} aria-hidden="true">` and the name and login
  block in `<Link href={profileHref} title="Open my profile">`. Each in-progress name is a `ProjectName` with
  `login={person.login}`, separated by `", "`, followed by ` in progress · `.

- [ ] **Step 1: Tests** (mock `next/link` the way `tests/peers-view.test.ts:7-9` does)

```ts
const bob = { login: "bob", fullName: "Bob Lee", photo: null, level: 3, grade: "Cadet", inProgress: [{ name: "minishell", slug: "42cursus-minishell" }, { name: "cub3d" }], evalPoints: 1, wallet: 2 };
test("in-progress projects link to the person's intra page, and a project with no slug stays plain", () => {
  const out = renderToStaticMarkup(createElement(PersonSummary, { person: bob }));
  expect(out).toContain('href="https://projects.intra.42.fr/42cursus-minishell/bob"');
  expect(out).toContain("</a>, cub3d in progress · ");
});
test("with a profile link, no link is nested inside another", () => {
  const out = renderToStaticMarkup(createElement(PersonSummary, { person: bob, profileHref: "/u/bob" }));
  expect(out).toContain('href="/u/bob"');
  expect(/<a[^>]*>(?:(?!<\/a>).)*<a/s.test(out)).toBe(false);
});
```

Also update the existing `inProgress: []` test at line 67 if typecheck needs it (an empty array is fine as it is).

- [ ] **Step 2: Run and see them fail**: `npx vitest run tests/pace-view.test.ts`
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run and see them pass**: `npx vitest run tests/pace-view.test.ts`
- [ ] **Step 5: Commit**: `feat(projects): in-progress projects link to intra; split the profile link so links don't nest`

### Task 5: Find Peers headings open the project page

**Files:**
- Modify: `src/components/PeersView.tsx:27-29` (the heading uses `<ProjectName name={g.project} slug={g.slug} />` with no login)
- Test: `tests/peers-view.test.ts`

- [ ] **Step 1: Test.** Give `minishell` the slug `"42cursus-minishell"`. The existing heading assertion becomes
  `'class="project-link" href="https://projects.intra.42.fr/projects/42cursus-minishell" target="_blank" rel="noreferrer">minishell</a> <span class="muted">2</span>'`.
  Add one case: a group with no slug renders `minishell <span class="muted">2</span>` with no `projects.intra` link.
- [ ] **Step 2: Run and see it fail**: `npx vitest run tests/peers-view.test.ts`
- [ ] **Step 3: Implement**
- [ ] **Step 4: Full check**: run `npm test && npm run typecheck && npm run lint`. Expected: all pass with 0 errors. Then
  open `/`, `/u/<login>` and `/peers` on the running dev server and click one link of each kind. Each should open the right
  intra page in a new tab.
- [ ] **Step 5: Commit**: `feat(peers): project headings open the project's intra page`
