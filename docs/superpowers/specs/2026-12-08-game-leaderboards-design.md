# Game leaderboards (paste version)

Date: 2026-12-08. Size: a project (a database, a new page, three parsers).
Step 2 of 2; step 1 (hosting on Vercel) is live at `https://42kl-dashboard.vercel.app`.

## Intent

The owner wants a daily leaderboard for each of the three games in the quick links, like the
one the Wordle app posts in Discord: who at 42KL played today and how they did. Identity comes
from the intra sign-in. A Discord link was considered and put off; this is the paste version.

## Goals

- A student who finished a game pastes the game's own "share" text; the site reads the score
  and puts them on that game's board for that puzzle under their intra login.
- One board per game per puzzle: Wordle, Krillion, Contexto. Today's is shown first; earlier
  ones can be paged back to.
- One entry per student per game per puzzle. Pasting again replaces nothing: the first stands.
- Works on the hosted site and locally.

## Non-goals

- Reading results from Discord or from the games themselves.
- All-time rankings, streaks, averages. (The table keeps what they would need.)
- Other games, or letting students add games.
- Proof that a score is real. Pasted text can be edited; the site only checks its shape.

## Would count as a failure

- A student able to post a score under someone else's login.
- Text that is not a share text (or is for an archive / unlimited game) landing on a board.
- A paste of an old puzzle landing on today's board.
- The dashboard breaking when the database is unreachable.

## Approaches

**Where it shows**
- **A. Its own page `/leaderboard` (picked, builder's call: the owner said "just build").** A tab
  per game, the paste box at the top, a "Leaderboard" link in the quick links column.
- B. A card on the dashboard. More visible, but pushes the map down and crowds a phone screen.

**Where scores live**
- **Neon Postgres through the Vercel Marketplace (picked).** The data is rows ranked by a
  column, which is what SQL is for; free plan; Vercel sets the connection variable itself.
- Upstash Redis. Fine for one sorted board, awkward for "page back" and later statistics.
- The Runtime Cache already in use. Rejected: it may drop entries at any time.

## Design

### The share texts (read from each game's own code on 2026-12-08, Wordle from memory)

| Game | Text starts like | Puzzle | Score | Better is |
|---|---|---|---|---|
| Wordle | `Wordle 1,234 3/6` (`X/6` = failed, `*` after = hard mode) | 1,234 | guesses 1–6, or failed | fewer; failed last |
| Krillion | `Krillion #57 🦐 8421  …` | 57 | 8421 | higher |
| Contexto | `I played contexto.me #812 and got it in 45 guesses.` (may add `and 2 hints`; `but I gave up in …`) | 812 | guesses, hints, gave up | fewer guesses, then fewer hints; gave up last |

Rejected with a plain message: Krillion archive (`⟲`), unlimited (`∞`) and shuffle texts; any
text that matches none of the three; numbers out of range (a Wordle score of 9/6).
The parser picks the game from the text, so there is one paste box, not three.

### Which puzzle is "today"

- Wordle's number follows the calendar (the builder confirms the start date against a real
  share text). A paste is accepted for today's number or the one either side of it (time zones).
- Krillion and Contexto: the builder finds how each numbers its days from the game's code and
  does the same. If that cannot be established for a game, the fallback is: accept the highest
  number already on the board, one above it, or one below.

### Data

One table, `scores`: game, puzzle number, intra login, display name, score fields (guesses or
points, hints, solved yes/no, hard mode yes/no), the pasted text (trimmed, max 500 characters),
time posted. Unique on (game, puzzle, login).

### Page and routes

- `/leaderboard` (signed-in KL students only, like every other page): tabs for the three games;
  the paste box with a "Post" button and the result message; the board as rank, login (linking
  to the student's profile page), score, with the reader's own row marked; "‹ earlier" and
  "later ›" for other puzzles; an empty board says "Nobody has posted today yet."
- `GET /api/leaderboard?game=…&puzzle=…` and `POST /api/leaderboard` (the text). The login is
  taken from the session, never from the request.
- Quick links gain "Leaderboard" under the games. It is an in-site link, not a new tab.
- No requests to 42 are needed by any of this.

### Failure

- Database down or not configured: the page says the leaderboard is unavailable; the rest of
  the site is untouched. Locally without a database variable it says how to set one.

## Steps only the owner can do

- Approve adding Neon to the Vercel project (free plan; may ask to accept Neon's terms in the browser).
- Try it on the hosted site with a real share text from each game.

## Left to the builder

- Exact parsing rules and messages, table column types, ties (same score: earlier post first).
- The database client and where its one lazy connection lives.
- Local development: use the same Neon database through a pulled `.env.local` variable, or a
  separate branch of it.
- Tests: each parser against real and malformed texts; ranking order per game; one entry per
  student; the routes with a fake store.

## Builder's calls (not asked of the owner)

- Own page, one paste box, first post stands.
- Neon Postgres.
- Hard mode and hints are shown but only hints affect ranking.
