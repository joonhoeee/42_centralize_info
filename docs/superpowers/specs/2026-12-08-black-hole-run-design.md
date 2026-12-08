# Black Hole Run: a maze-chase game with a weekly leaderboard

Date: 2026-12-08. Size: a project, shaped like 42 Stack (`2026-12-08-stack-game-design.md`).

## Intent

A second game on the dashboard whose scores reach the leaderboard by themselves. It is a
maze-chase game: a familiar kind of game, but an original one. It is not a copy of Pac-Man and
must not be made into one: its own name, maze, characters, rules for the chasers, and look.

## Goals

- `/run`: steer a student around a maze collecting XP dots while three black holes give chase.
  A coffee lets the student clear black holes for a short while. An emptied maze starts a faster round.
- Arrow keys on a computer; swipes and on-screen arrows on a phone. P pauses; hiding the tab pauses.
- Three lives. When the game ends the score is recorded under the player's intra login; the best
  of the week counts. A week starts Monday 08:00 GMT+8, as for 42 Stack.
- A fifth card on the leaderboard page and a "Black Hole Run" quick link under "42 Stack".

## Non-goals

Pac-Man's name, maze, characters, colours, sounds or ghost behaviours. Sound. Saved games.
Proof that a score is real (the server only refuses impossible numbers).

## Would count as a failure

- A score recorded under another login or with no session; last week's scores on this week's board.
- A dot that cannot be reached, so a round can never be cleared.
- A black hole passing through the player without either being caught.
- Breaking 42 Stack's scores while sharing its storage code.

## Approaches

- **Tile-by-tile game as plain functions, drawn with page elements (picked).** Same shape as
  42 Stack: testable without a browser, themed by CSS. Movement is one tile per tick, which is
  less smooth than a canvas game but always exact.
- Canvas with smooth movement. Looks better, but untestable here and far more code.

**Storage:** a second table of the same shape (`run_scores`) made by the same code as
`stack_scores`, instead of altering the existing table. Nothing already stored is touched.

## Design

- **Maze:** 19 × 19, the builder's own layout, with one side-to-side tunnel, four coffees and
  three black holes starting in the middle.
- **Each tick:** the student moves one tile (turning as soon as the way is open), then black
  holes move. Black holes move 3 ticks in 4; every other tick while a coffee lasts.
- **Black holes:** one takes the shortest way to the student; one wanders; one wanders until the
  student is within 8 tiles, then hunts. While a coffee lasts all three move away. They do not
  reverse unless at a dead end.
- **Score:** dot 10, coffee 50, black holes cleared on one coffee 200, 400, 800.
- **Speed:** tick 180 ms in round 1, 15 ms faster each round, never under 90 ms. A coffee lasts
  40 ticks in round 1, 5 fewer each round, never under 15.
- **Recording:** the page sends score, round reached, ticks and playing time to `/api/run/score`.

## Left to the builder

The maze drawing, start delays, swipe handling, plausibility limits, colours, tests.

## Builder's calls

Name "Black Hole Run"; three lives; no bonus items; a second table over altering the first;
merge, push and deploy when checks pass, as the owner asked ("deploy it same as the tetris").
