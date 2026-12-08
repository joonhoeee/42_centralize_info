# Pace and milestone deadline on the student card

Date: 2026-12-08. Size: a small project (one saved setting, one calculation, one line on a card).

## Intent

The card says "Blackhole in N days" using the date 42's API returns. That date is set when the
cursus is created and never moves, so it is wrong for anyone on the pace system. The owner wants
the card to show what intra shows: the pace, the days spent out of the days allowed for the
current milestone, and the real deadline.

## Goals

- The line on the Me card reads like intra's own box, for example:
  `Pace 22 · Milestone 2 · 96/109 days · deadline 21 Dec 2026 (13 days left)`
- It stays right without the student touching it as they finish projects.
- The stale black hole date is no longer shown anywhere.

## Non-goals

- Freezes, bonus days and any other adjustment staff make. Intra stays the authority.
- Changing or reporting a pace to 42. The pace kept here is only this site's copy.
- The weekly hours chart from intra's box.

## Would count as a failure

- A deadline that differs from intra's for a student with no freeze or bonus days.
- A student able to set someone else's pace.
- A wrong number shown with no hint that it is an estimate.
- The card breaking when the database is unreachable.

## What was established (2026-12-08)

- 42's API has no pace field. `blackholed_at` on the owner's record is cursus start + 267 days,
  written before the cursus began and never updated.
- An unofficial table (github.com/LLuisPP/deadlines42Public) gives days from cursus start to the
  end of each milestone:

  | Milestone | 8 | 12 | 15 | 18 | 22 | 24 |
  |---|---|---|---|---|---|---|
  | 0 | 8 | 13 | 18 | 24 | 30 | 45 |
  | 1 | 32 | 48 | 60 | 72 | 88 | 118 |
  | 2 | 54 | 81 | 101 | 121 | 148 | 178 |
  | 3 | 90 | 134 | 168 | 201 | 246 | 306 |
  | 4 | 141 | 211 | 264 | 316 | 387 | 447 |
  | 5 | 212 | 318 | 398 | 478 | 584 | 644 |
  | 6 | 244 | 365 | 457 | 548 | 670 | 730 |

- Checked against the owner's intra box (pace 22, deadline 21/12/2026, "96 days on 109"):
  cursus start 27 July 2026 counted as day 1, day 148 is 21 December. The 109 days run from
  3 September, the day the last project of milestone 1 was validated, to the deadline.
  One student, one milestone: the rule is confirmed for that case only.

## Approaches

- **A. The student picks a pace once; the site works out the milestone from finished projects
  (picked by the owner).** Matches intra's numbers and needs no upkeep by the student. Needs a
  list of which projects make up each milestone, kept in the code.
- B. The student picks pace and milestone. No project list, but a manual step at every
  milestone, and the count could only run from cursus start (135/148 instead of 96/109).
- C. The student types the deadline intra shows. Exact, but retyped at every milestone.

## Design

### The rule

- Day counting is by calendar day in Kuala Lumpur time.
- **Milestone:** the first milestone whose required projects are not all validated.
- **Deadline:** cursus start date + (table days for that pace and milestone − 1).
- **Window start:** the date the last required project of the previous milestone was validated;
  for milestone 0, the cursus start date.
- **Shown:** days spent = today − window start; days allowed = deadline − window start;
  days left = deadline − today. After the deadline: "N days over" in the warning colour.
- All seven milestones done, or the cursus has an end date: "Common core finished", no deadline.
- No 42cursus (a Pisciner): no pace line.

### The milestone list

One file maps each milestone to its required projects, by 42's project names, with "any one of"
groups where the curriculum offers a choice. **The owner supplies it** as a screenshot of the
intra project graph; nothing here guesses it. Known so far from the owner's record: milestone 1
ended on the day push_swap and Exam Rank 02 were validated, with ft_printf and get_next_line
before them and Born2beroot after.

Students on an older curriculum have projects that are not on the list. If a student's finished
projects cannot be placed (a later milestone's project is validated while an earlier one is
open), the card shows the pace and "milestone unknown" rather than a number.

### The pace

- Kept in the existing Neon database: one row per login with the pace (8, 12, 15, 18, 22 or 24).
- On the Me card, a student with no pace sees "Set your pace" with the six choices; once set,
  the pace is a small control they can change at any time (intra moves students between paces).
- `GET` comes with the card's data; `PUT /api/pace` saves it. The login is taken from the
  session, never from the request.
- On another student's profile the line appears only if that student has set a pace here.
  Otherwise nothing is shown in its place.

### Honesty

The line carries a small "estimate" note whose hover text says it comes from an unofficial
table and ignores freezes and bonus days.

### Failure

Database down or not configured: the card shows everything else and no pace line.

## Left to the builder

- Table and column names, the exact wording and layout of the line and the picker.
- Where the calculation lives and how the card gets the pace alongside 42's data.
- Tests: the owner's case (pace 22, start 27 July, milestone 1 done 3 September, today
  8 December → milestone 2, 96/109, 21 December, 13 left); every pace and milestone against the
  table; milestone 0; overdue; finished; unplaceable projects; the route with a fake store.

## Builder's calls (not asked of the owner)

- Kuala Lumpur calendar days, and the "day 1" reading of the table.
- "Milestone unknown" rather than a guess when projects do not fit the list.
- Dropping the old black hole line everywhere, including for students with no pace set.
- The "estimate" note.

## Added on approval (2026-12-08)

The owner approved the design and asked for three things in the style of intra's own dashboard.
They sent intra's dashboard, not the project graph, so the milestone list is still incomplete.

### Confirmed by the second screenshot

"Common Core ETA 26/05/2028" is cursus start + 670 − 1 days: the "day 1" reading holds for the
whole pace, not only for milestone 2.

### The milestone list, as far as it is known

Milestone 0: Libft. Milestone 1: ft_printf, get_next_line, push_swap, Exam Rank 02 (inferred
from the owner's dates, not read from 42). Milestones 2 to 6: unknown. The site therefore stops
at the first milestone it has no list for. Because that is wrong for a student who is further
on, the pace control also lets the student set the milestone by hand ("auto" or 0–6). With a
milestone set by hand, the window starts on the previous milestone's scheduled deadline.
(Builder's call; replaces "milestone unknown".)

### Pace card, in intra's layout

A card beside the Me card: "Pace 22" and "Milestone deadline 21/12/2026" across the top, a ring
showing "96 days / on 109". Under the first row, a full-width bar: "Common core ETA" with its
date at the left, then months along the top, one block per milestone sized by its scheduled
days, a tick on the finished ones and a line at today. The same card and bar appear on another
student's profile when they have set a pace. Intra's weekly hours chart is not copied.

### Logtime calendar

A card with the current month and the three before it as small calendars; each day is shaded by
the hours the student was logged in at a cluster seat that day (KL days; a session that crosses
midnight is split; one still running counts up to now). Hovering a day gives the time. Source:
42's seat sessions for that student, re-read at most every 10 minutes. On the dashboard only.

### Event rows with more in them

Each row of Upcoming becomes a small block like intra's agenda: a coloured date tile (weekday,
day, month), "Exam" or "Event" and the name, for an exam the projects it covers, then how long
it runs, "in N days" / "today" / "tomorrow" with the start time, the place, and the seats taken.
"Registered" and the Register button stay. Clicking the name still opens the details pop-up.
