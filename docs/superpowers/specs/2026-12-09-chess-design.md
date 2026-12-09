# Chess: against the computer or other cadets, rated, with a leaderboard

Date: 2026-12-09. Size: a project (a game page, lobbies, live games, ratings, a board).

## Intent

The owner wants chess on the dashboard, next to 42 Stack and Black Hole Run. People at 42KL can
play the computer, or play each other live from lobbies they create and join. Games between
people are rated, and the ratings form a chess leaderboard, so it is both a way to pass a break
and a long-running answer to "who is the best player on campus".

## Goals

- `/chess`, signed-in only (like `/stack`), opens on one choice: **vs Computer** or **vs Players**.
- **vs Computer:** pick a difficulty (Easy, Medium, Hard), then a side (White, Black), then play.
- **vs Players:** **Create lobby** (with settings, then wait for an opponent) or **Join lobby**
  (a list of open public lobbies, or a code for a private one).
- **Lobby settings** (the owner accepted these as proposed):
  - Side for the creator: White, Black, Random (default Random).
  - Time control: 1+0, 3+2, 5+3 (default), 10+0, 15+10, or No clock. "5+3" means 5 minutes for
    each player for the whole game, plus 3 seconds added after each of their moves.
  - Public (listed under Join) or Private (joined by code or link only). Default Public.
  - Rated or Casual. Default Rated.
  - Takebacks: Off (default) or On. When On, a player can ask to undo their last move and the
    opponent accepts or declines.
  - Variant: standard chess only.
- **Always available in a game between people:** resign, offer a draw (accept or decline),
  and automatic endings: checkmate, stalemate, threefold repetition, the 50-move rule,
  insufficient material, and running out of time.
- **Ratings:** every finished rated game changes both players' ratings. A **Chess** tab on
  `/leaderboard` lists everyone who has played a rated game, highest rating first, with games
  played and win/draw/loss counts.
- A "Chess" link wherever 42 Stack and Black Hole Run are linked today (the quick links column
  and `OWN_GAMES` in `src/lib/games/boards.ts`, which puts "Play Chess →" on its leaderboard card).

## Non-goals

- Ratings or leaderboard entries from games against the computer.
- Chess variants (Chess960 and others), spectators, chat, game analysis, saved game archives
  to browse, tournaments, or a rematch button.
- Instant move delivery (see Approaches). A move may take up to about a second to appear.
- Cheat detection (someone running an engine in another tab). This is a campus game.

## Would count as a failure

- A move made, or a game won or lost, under someone else's login, or with no session.
- An illegal move accepted by the server, or a move accepted when it was not that player's turn.
- A player's clock running while it is not their turn, or a game that never ends because a
  player left (the game must end on time or on abandonment, see below).
- A rating changed twice for one game, or a casual or aborted game changing a rating.
- Losing on time only because of the polling delay in normal play at 3+2 or longer.

## Approaches

The owner chose **A**.

- **A. Moves in Neon, pages check about once a second (chosen).** New tables beside `scores` in
  the existing Neon database. The server checks and time-stamps every move and keeps the clocks;
  each player's page asks for updates about every second. No new services; fits how the site
  already refreshes its cards. Cost: up to about a second before a move appears for the
  opponent, which counts against their clock. That is negligible at 3+2 and longer, and
  noticeable at 1+0.
- **B. WebSockets on Vercel Functions, with a Redis relay.** Instant moves, but a second service
  and much more code for dropped connections. Not chosen; could replace A's transport later
  without changing the board, rules or ratings.
- **C. A hosted real-time service (Ably, Pusher).** Instant with less code than B, but a third
  party with its own limits and pricing, and game data passes through it. Not chosen.

## Design

### Shared pieces

- **Rules:** the `chess.js` library, in the browser (to show legal moves) and on the server
  (to accept or refuse each move). The server's copy is the one that counts.
- **Board:** one board component used by both modes. Click a piece then a square, or drag it.
  Shows legal moves for the picked piece, the last move, check, a promotion picker (queen, rook,
  bishop, knight), the move list, and is flipped so the player's own side is at the bottom.
  Works on a phone. Piece pictures: a freely licensed set with any required credit, or Unicode
  chess symbols. Not a copy of any chess site's look.

### vs Computer

- The Stockfish engine (WebAssembly build) runs in the player's browser in a Web Worker. Nothing
  about these games reaches the server.
- Easy, Medium and Hard are Stockfish's skill level plus a short thinking time, set so that Easy
  is beatable by a beginner and Hard by very few.
- No clock. Resign and "new game" buttons. The game in progress is kept in the browser, so a
  refresh picks it up again.

### vs Players: lobbies

- A player can have only one open lobby or unfinished game at a time.
- Creating a lobby shows a waiting screen with the settings and, for a private lobby, a code and
  a link (`/chess/join/<code>`). The creator can cancel it.
- The Join list shows each open public lobby: creator's login and rating, time control, rated or
  casual, and the side the joiner would get. It refreshes about every two seconds.
- An open lobby is removed when its creator cancels it, or when the creator's waiting page has
  not checked in for 90 seconds (they closed the tab; 90 rather than 30 because browsers slow
  hidden tabs to about one check-in a minute).
- When someone joins, sides are fixed (Random is decided then) and both pages go to the game.

### vs Players: live games

- The server keeps each game's moves, whose turn it is, each player's remaining time, and when
  the current turn started. Each move carries the number of moves the sender has seen, so a move
  sent against an out-of-date position is refused.
- **Clocks:** when a move arrives, the server takes the time since the turn started off the
  mover's clock, then adds the increment. A clock reaching zero is noticed on the next move or
  check-in by either player, and that player loses (or it is a draw if the opponent cannot
  possibly checkmate, as chess rules say). Each page counts down locally between check-ins so
  the clock looks smooth.
- **Start:** neither clock runs until that player has made their first move. If White has not
  moved within 30 seconds of the game starting, or Black within 30 seconds of White's first
  move, the game is aborted: no result, no rating change.
- **Nobody watching:** if both players leave, a game whose clock has run out (or that has been
  abandoned) is settled the next time the server reads it for any reason: a check-in, the Join
  list, the leaderboard, or either player opening `/chess`. Its rating change is applied then.
- **Coming back:** a player who opens `/chess` while they have an open lobby or an unfinished
  game is taken straight back to it.
- A player cannot join their own lobby.
- **Leaving:** if a player's page has not checked in for 90 seconds while it is their turn in a
  game with no clock, the opponent may claim the win. With a clock, the clock simply runs out.
- **Draw offers and takebacks** are stored on the game and shown to the opponent on their next
  check-in, with accept and decline. A takeback undoes the asker's last move (and the opponent's
  reply, if there is one) and puts the clocks back as they were.
- The game page polls about once a second while the game is on, using the same pausing-when-
  hidden idea as `usePolling`; a hidden tab still checks in often enough not to count as gone.

### Ratings and the leaderboard

- **Elo**, starting at 1200. A player's first 20 rated games use a larger step (K = 40), then
  K = 20, so new players find their level quickly. Ratings are whole numbers.
- A rated game's result and both rating changes are written in one database transaction, once.
  Aborted and casual games change nothing.
- The **Chess** tab on `/leaderboard` is not weekly: it shows current ratings, highest first,
  with games played and W/D/L. Players with fewer than 10 rated games show their rating with a
  "?" and are listed after everyone else. The page's earlier/later week buttons do not appear on
  this tab.
- The end-of-game screen shows the result and each player's rating change ("1216 (+16)").

### Data

New tables in the existing Neon database (`DATABASE_URL`), created on first use like `scores`:
games (with their settings, status, moves, clocks, offers and result), and ratings per login.
Lobbies can be games in a "waiting" status rather than a separate table.

## Left to the builder

- Table columns, API route names and shapes, and how routes split between lobby and game.
- The exact Stockfish skill levels and thinking times for Easy, Medium and Hard.
- The Stockfish build and how it is served (it should be served from the site itself).
- Whether the board is built by hand or uses a small React chessboard library, and which piece
  set is used, as long as the licence allows it and the look is the site's own.
- How the Join list and waiting screen look, within the site's existing styles and tokens.

## Calls made in writing this (the owner has not ruled on these)

- Rated or Casual is a lobby setting, default Rated, so friends can still play for fun.
- Takebacks are allowed in rated games when switched on, because the opponent must agree.
- Games against the computer are not rated and are never sent to the server.
- Elo with K = 40 for the first 20 games, then K = 20, starting at 1200.
- 30-second abort rule, 90-second leaving rule for no-clock games, 90-second lobby expiry
  (raised from 60 and 30 after review: hidden browser tabs check in only about once a minute).
- One open lobby or game per player at a time; opening `/chess` returns you to it.
- Clocks start only after each player's first move (the 30-second abort window covers that).
- Unattended games are settled whenever the server next reads them, rather than by a timer.
- Under-10-games players marked "?" and listed after established players.
