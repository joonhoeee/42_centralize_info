# Project names link to intra — design

Size: small change.

## Intent

Wherever the app shows a project name, clicking it should open that project on intra, so you can get to the marks,
evaluations and team without searching for them yourself.

## Goals

- **Project tiles** (`ProjectsCard`, on the dashboard and on `/u/[login]`), both in-progress and finished: open that
  person's page for the project, `https://projects.intra.42.fr/<slug>/<login>`.
- **The "… in progress" line** (`PersonSummary`, the dashboard card and the profile card): each name is its own link to
  the same per-person page.
- **Find Peers headings** (`PeerGroups`): the project name opens the project's general page,
  `https://projects.intra.42.fr/projects/<slug>`. A heading covers many cadets, so no single person's page fits.

## Non-goals

- The exam "For:" lists in Upcoming and EventDetails stay as plain text.
- The pass/fail trail cells in ProjectsCard stay as they are (they're decorative and hidden from screen readers).

## Anti-goals

- Links that silently 404. A link must never be built from a slug guessed from the name.

## Approaches

1. **Carry 42's project slug alongside the name (picked).** 42 already sends `project.slug` in every `projects_users`
   row we fetch, so this needs no extra requests.
2. Make up the slug from the name (lowercase, dashes). Rejected: it's wrong for exams, the piscine and renamed
   projects, and those links break without anyone noticing.
3. Link to an intra search instead. Rejected: it lands on a list rather than the page, which isn't what was asked for.

## Decided

- Data: `RawProjectUser.project` gains `slug`. In-progress entries become `{ name, slug }` instead of bare strings, and
  `FinishedProject` gains `slug`. `PeerGroup` gains `slug`. All of this is set in `profile.ts`, `trim.ts` and the types.
- One small helper (for example `src/lib/links.ts`) builds both URL shapes, so the URL format lives in one place.

## My calls (correct me if wrong)

- Links open in a new tab with `rel="noreferrer"`, like the app's other intra links.
- Tiles: the project **name** becomes the link, not the whole tile. Styling stays as it is now, with an underline on
  hover/focus so it reads as clickable.
- If a slug is missing (an old cached response, say), the name shows as plain text, not a broken link.
- The shared cache can hold an entry for up to 48h, and the in-progress shape changes from strings to objects. So the
  `me`, `user` and `peers` cache keys get a version bump; old entries are never read back. (This replaces "fall back to
  plain text until refresh", which would have shown blank names for old in-progress entries.)

## Left to the builder

- The exact hover style, kept to the existing tokens. Updating the unit tests for `splitProjects`, `toPeers` and
  `groupProjects`.
