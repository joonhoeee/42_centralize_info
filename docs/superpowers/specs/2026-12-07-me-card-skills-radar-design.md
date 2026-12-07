# Skills radar on the Me card — design

## Intent
The signed-in student sees their own skill levels as a radar chart inside the Me card
on the dashboard, under the name / level / blackhole lines, without opening their profile.

## Goals
- A radar chart in the Me card: one spoke per skill, a filled shape for the levels.
- Skills come from the same cursus the card's level comes from (42cursus, else most recent).
- Hovering (or tapping) a point shows the skill's full name and level to two decimals.
- No extra calls to 42: `/api/me` already fetches the record that holds the skills.

## Non-goals
- The profile page keeps its bars (they show level and percentage, which the subject asks for).
- No comparison with other students, no history.

## Anti-goals
- The card must not break or look empty for a student with few or no skills.
- No horizontal scrolling at 360 px width.

## Approaches
- **A. Radar chart (picked by the owner).** The shape 42 students know from intra; overall profile at a glance; exact numbers on hover.
- **B. Bars as on the profile page.** Exact numbers always visible, but 10+ rows make the card a long list.
- A charting library was considered and dropped: one static SVG shape does not justify a dependency.

## Design
- `Me` gains `skills: { name: string; level: number }[]`, filled in `toMe` from the picked cursus, sorted by name so spokes do not jump between refreshes.
- Geometry is a pure, tested helper in `src/lib/view.ts`:
  `radarPoints(skills, radius) → { name, level, x, y, labelX, labelY, anchor }[]` and a `radarMax(skills)`.
- New component `SkillsRadar.tsx`: plain SVG scaled by `viewBox`, placed in the Me card below the existing lines, outside the profile link.

Designer's calls (not the owner's; change on request):
- Scale: the outer ring is the highest skill level rounded up to a whole number (minimum 5), with a faint ring per whole level. A fixed 0–20 scale would squash a level-3 student into a dot.
- Labels: skill name shortened to its first word(s), max 12 characters, full name in the hover text.
- Fewer than 3 skills cannot form a shape: show them as "Name 1.23" text lines; none: "No skills yet".
- Size: about 220 px tall, centred; on narrow screens it scales down with the card.
- Colours: the existing accent colour, working in light and dark.

## Left to the builder
Exact CSS, label placement tuning, test fixtures.
