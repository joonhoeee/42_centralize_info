# 42 Stack: a falling-blocks game with a weekly leaderboard

Date: 2026-12-08. Size: a project (a game, a table, a page, a board).

## Intent

The owner wants a game on the dashboard whose results reach the leaderboard by themselves, with
no pasting. It is a falling-blocks game: a familiar kind of game, but an original one with its
own name, look and set of shapes. It is not a copy of Tetris and must not be made into one.

## Goals

- `/stack`: shapes fall into a 10 × 20 well; move, rotate, drop; full rows clear; it speeds up.
- Keyboard on a computer, on-screen buttons on a phone.
- When a game ends the score is recorded under the player's intra login. Unlimited plays; the
  best score of the week counts.
- A fourth leaderboard tab, "42 Stack", ranked by highest score, for the current week. A week
  runs from Monday 08:00 Malaysian time (GMT+8) to the next. Earlier weeks can be paged back to.
- A "42 Stack" button in the quick links column.

## Non-goals

- Tetris's name, piece set, colours, music or exact rules. Multiplayer. Saved games. Sound.
- Proof that a score is real: the game runs in the browser. The server only refuses
  impossible numbers.

## Would count as a failure

- A score recorded under someone else's login, or with no session.
- Last week's scores showing on this week's board after Monday 08:00.
- A worse later game replacing a better score.
- The game breaking the rest of the site when the database is down (the game must still be playable).

## Approaches

- **Game logic as plain functions, drawn with page elements (picked).** Testable without a
  browser; follows the light and dark themes through CSS.
- A canvas game. Smoother at high speed, but untestable here and needs its own theming.
- An off-the-shelf game library. Rejected: a dependency for a few hundred lines.

## Design

- **Shapes (ten):** corner (3 squares), short bar (3), square (4), bar (4), tee, ell, jay, ess,
  zed (4 each) and a "U" (5). Dealt from a shuffled bag so every shape appears once per ten.
- **Score:** rows cleared at once 1/2/3/4 → 100/300/500/800 × level; soft drop 1 a row, hard
  drop 2 a row. Level rises every 10 rows; fall time 800 ms at level 1, 60 ms faster per level,
  never under 80 ms.
- **Keys:** ← → move, ↑ rotate, ↓ soft drop, space hard drop, P pause. Pauses when the tab is hidden.
- **Recording:** the page sends score, rows, shapes placed and playing time. The server takes the
  login from the session, refuses numbers the rules cannot produce, and keeps the highest score
  per student per week, plus how many games they played.
- **Week:** Monday 08:00 GMT+8 is Monday 00:00 UTC, so a week number is whole weeks since
  Monday 5 January 1970 UTC.
- **Data:** table `stack_scores` (week, login, score, rows, plays, time of best) in the Neon database.
- **Leaderboard:** the existing page and route serve the "42 Stack" tab; its heading reads
  "Week of 7 Dec" and its empty state "Nobody has played this week yet."

## Left to the builder

Rotation near walls, exact plausibility limits, layout, colours, tests.

## Builder's calls

Name "42 Stack"; ten shapes; best-of-week; no ghost piece or hold; built on the unmerged
`feat/paste-and-post` branch.
