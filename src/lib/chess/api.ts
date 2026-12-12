// The live-game API, shared by chess and Chinese chess: each route file passes its variant (which tables, which
// rules) and exports what these return.
import { answer, cancel, checkIn, claimAbandoned, join, move, newCode, newLobby, offer, resign, sideOf, type GameRecord, type Outcome } from "./game";
import { historyOf, parseComputerGame, type HistoryEntry } from "./history";
import { activeGame, ALREADY_OPEN, chessRoute, refused, settled, write } from "./load";
import { PUZZLE_START_RATING, SEEN_KEPT, puzzleRatingChange, type Puzzle, type PuzzlePlayer } from "./puzzles";
import { parseSettings, type TimeControl } from "./settings";
import type { ChessStore } from "./store";
import type { Variant } from "./variant";
import { playerView, viewFor } from "./view";

export type LobbyItem = {
  id: string;
  creator: string;
  rating: number;
  provisional: boolean;
  time: TimeControl;
  rated: boolean;
  /** The side the person joining would play. */
  joinerSide: "white" | "black" | "random";
};
export type LobbyList = { lobbies: LobbyItem[]; mine: { id: string; status: "waiting" | "playing" } | null };

/** GET …/lobbies: open public lobbies made by others, and the lobby or game you are in, if any. */
function lobbiesGET(v: Variant) {
  return chessRoute(async (login, store, now) => {
    const open = [];
    for (const g of await store.open()) {
      if (g.creator === login) continue;
      const s = await settled(store, g, now, v.rules);
      if (s.status === "waiting") open.push(s);
    }
    const ratings = await store.ratings(open.map((g) => g.creator));
    const lobbies: LobbyItem[] = open.map((g) => {
      const p = playerView(g.creator, ratings);
      const side = g.settings.side;
      return {
        id: g.id,
        creator: g.creator,
        rating: p.rating,
        provisional: p.provisional,
        time: g.settings.time,
        rated: g.settings.rated,
        joinerSide: side === "random" ? "random" : side === "w" ? "black" : "white",
      };
    });
    const mine = await activeGame(store, login, now, v.rules);
    const body: LobbyList = { lobbies, mine: mine ? { id: mine.id, status: mine.status as "waiting" | "playing" } : null };
    return Response.json(body);
  }, v);
}

/** POST …/lobbies {settings}: open a lobby. Private ones get a code to share. */
function lobbiesPOST(v: Variant, req: Request) {
  return chessRoute(async (login, store, now) => {
    const settings = parseSettings(await req.json().catch(() => null));
    if (!settings) return refused("Those lobby settings aren't possible.");
    if (await activeGame(store, login, now, v.rules)) return refused(ALREADY_OPEN, 409);
    const make = () => newLobby(crypto.randomUUID(), login, settings, settings.visibility === "private" ? newCode(Math.random) : null, now);
    let lobby = make();
    try {
      await store.create(lobby);
    } catch {
      lobby = make(); // a code clash is the likely cause: one more try with a fresh code
      await store.create(lobby);
    }
    return Response.json(viewFor(lobby, login, await store.ratings([login]), now), { status: 201 });
  }, v);
}

const GONE = "That lobby doesn't exist or has closed.";
const RETRIES = 3;

/**
 * POST …/join {id} or {code}: take the empty seat in a lobby, which starts the game.
 * Asking again once you are in the game (a refresh, the link opened twice) just returns the game.
 */
function joinPOST(v: Variant, req: Request) {
  return chessRoute(async (login, store, now) => {
    const body = (await req.json().catch(() => null)) as { id?: unknown; code?: unknown } | null;
    const find = () =>
      typeof body?.id === "string" ? store.get(body.id) : typeof body?.code === "string" ? store.byCode(body.code.trim().toUpperCase()) : Promise.resolve(null);
    const respond = async (g: NonNullable<Awaited<ReturnType<typeof find>>>) =>
      Response.json(viewFor(g, login, await store.ratings([g.white!, g.black!]), now));

    // The creator's waiting page checks in every few seconds, which also changes the stored lobby,
    // so a lost race is usually not a real one: read again and try once more.
    for (let attempt = 0; attempt < RETRIES; attempt++) {
      const found = await find();
      if (!found) return refused(GONE, 404);
      const lobby = await settled(store, found, now, v.rules);
      if (lobby.status === "cancelled") return refused(GONE, 404);
      if (lobby.status !== "waiting" && sideOf(lobby, login)) return respond(lobby);
      if (lobby.creator !== login && lobby.status === "waiting" && (await activeGame(store, login, now, v.rules))) return refused(ALREADY_OPEN, 409);
      const outcome = join(lobby, login, now, Math.random);
      if (!outcome.ok) return refused(outcome.message, outcome.status);
      const stored = await write(store, lobby, outcome.game);
      if (stored) return respond(stored);
    }
    return refused("Someone else already joined that lobby.", 409);
  }, v);
}

export type GameAction =
  | { action: "move"; uci: string; ply: number }
  | { action: "resign" }
  | { action: "cancel" }
  | { action: "claim" }
  | { action: "offer"; kind: "draw" | "takeback" }
  | { action: "answer"; accept: boolean };

type Ctx = { params: Promise<{ id: string }> };
const NOT_FOUND = "That game doesn't exist.";
const isMember = (g: GameRecord, login: string) => g.creator === login || sideOf(g, login) !== null;

async function view(store: ChessStore, g: GameRecord, login: string, now: number) {
  const ratings = await store.ratings([g.creator, g.white, g.black].filter((x): x is string => Boolean(x)));
  return Response.json(viewFor(g, login, ratings, now));
}

/** GET …/games/:id — the game as you see it. For its players this is also the check-in that says the page is open. */
function gameGET(v: Variant, { params }: Ctx) {
  return chessRoute(async (login, store, now) => {
    const found = await store.get((await params).id);
    if (!found || (!isMember(found, login) && found.status !== "waiting")) return refused(NOT_FOUND, 404);
    let g = await settled(store, found, now, v.rules);
    if (isMember(g, login)) g = (await write(store, g, checkIn(g, login, now))) ?? g;
    return view(store, g, login, now);
  }, v);
}

function apply(v: Variant, g: GameRecord, login: string, body: Partial<Record<string, unknown>>, now: number): Outcome | null {
  switch (body.action) {
    case "move":
      return typeof body.uci === "string" && typeof body.ply === "number" ? move(g, login, body.uci, body.ply, now, v.rules) : null;
    case "resign":
      return resign(g, login, now);
    case "cancel":
      return cancel(g, login);
    case "claim":
      return claimAbandoned(g, login, now);
    case "offer":
      return body.kind === "draw" || body.kind === "takeback" ? offer(g, login, body.kind, now) : null;
    case "answer":
      return typeof body.accept === "boolean" ? answer(g, login, body.accept, now) : null;
    default:
      return null;
  }
}

/** POST …/games/:id {GameAction}: a move, resignation, offer, answer, claim, or cancelling your lobby. */
function gamePOST(v: Variant, req: Request, { params }: Ctx) {
  return chessRoute(async (login, store, now) => {
    const body = (await req.json().catch(() => null)) as Partial<Record<string, unknown>> | null;
    const id = (await params).id;
    // Check-ins also change the stored game, so losing a race usually means nothing that matters moved:
    // read it again and re-apply. A real change (a move) is caught by the action itself, e.g. the move's ply.
    for (let attempt = 0; attempt < RETRIES; attempt++) {
      const found = await store.get(id);
      if (!found || !isMember(found, login)) return refused(NOT_FOUND, 404);
      const g = checkIn(await settled(store, found, now, v.rules), login, now);
      const outcome = body ? apply(v, g, login, body, now) : null;
      if (!outcome) return refused("That isn't something you can do in a game.");
      if (!outcome.ok) return refused(outcome.message, outcome.status);
      const stored = await write(store, g, outcome.game);
      if (stored) return view(store, stored, login, now);
    }
    return refused("The game changed. Try again.", 409);
  }, v);
}

/** How many of each kind of game the history shows. */
const LIMIT = 200;

export type HistoryList = { games: HistoryEntry[] };

/** GET …/history: your finished games, live and against the computer, newest first. */
function historyGET(v: Variant) {
  return chessRoute(async (login, store) => {
    const [live, computer] = await Promise.all([store.finished(login, LIMIT), store.computerGames(login, LIMIT)]);
    const body: HistoryList = { games: historyOf(login, live, computer, v.rules) };
    return Response.json(body);
  }, v);
}

/** POST …/history {id, level, side, moves, resigned}: keep a finished game against the computer. */
function historyPOST(v: Variant, req: Request) {
  return chessRoute(async (login, store, now) => {
    const game = parseComputerGame(await req.json().catch(() => null), v.rules);
    if (!game) return refused("That isn't a finished game against the computer.");
    await store.saveComputerGame({ ...game, login, endedAt: now });
    return new Response(null, { status: 201 });
  }, v);
}

/** The handlers for one variant's API, to export from its route files. */
export function liveApi(v: Variant) {
  return {
    lobbies: { GET: () => lobbiesGET(v), POST: (req: Request) => lobbiesPOST(v, req) },
    join: { POST: (req: Request) => joinPOST(v, req) },
    game: { GET: (_req: Request, ctx: Ctx) => gameGET(v, ctx), POST: (req: Request, ctx: Ctx) => gamePOST(v, req, ctx) },
    history: { GET: () => historyGET(v), POST: (req: Request) => historyPOST(v, req) },
  };
}

export type PuzzleStats = Omit<PuzzlePlayer, "login">;
export type PuzzleAnswer = PuzzleStats & { change: number; rated: boolean };

const fresh = (login: string): PuzzlePlayer => ({ login, rating: PUZZLE_START_RATING, attempts: 0, solved: 0, bestSprint: 0, seen: [] });
const stats = (p: PuzzlePlayer): PuzzleStats => ({ rating: p.rating, attempts: p.attempts, solved: p.solved, bestSprint: p.bestSprint, seen: p.seen });

/** GET …/puzzles: your puzzle rating, counts, best sprint and recently seen puzzles. */
function puzzlesGET(v: Variant) {
  return chessRoute(async (login, store) => Response.json(stats((await store.puzzlePlayer(login)) ?? fresh(login))), v);
}

/**
 * POST …/puzzles
 *  {id, solved}: a rated puzzle finished. The rating only moves the first time a puzzle is played.
 *  {sprint: score}: a sprint finished; kept if it beats your best.
 */
function puzzlesPOST(v: Variant, load: () => Promise<Puzzle[]>, req: Request) {
  return chessRoute(async (login, store) => {
    const body = (await req.json().catch(() => null)) as { id?: unknown; solved?: unknown; sprint?: unknown } | null;
    const player = (await store.puzzlePlayer(login)) ?? fresh(login);
    if (body && typeof body.sprint === "number" && Number.isInteger(body.sprint) && body.sprint >= 0 && body.sprint <= 500) {
      const next = { ...player, bestSprint: Math.max(player.bestSprint, body.sprint) };
      await store.savePuzzlePlayer(next);
      return Response.json({ ...stats(next), change: 0, rated: false } satisfies PuzzleAnswer);
    }
    if (!body || typeof body.id !== "string" || typeof body.solved !== "boolean") return refused("Send a puzzle id and whether it was solved.");
    const puzzle = (await load()).find((p) => p.id === body.id);
    if (!puzzle) return refused("There's no puzzle with that id.");
    if (player.seen.includes(puzzle.id)) return Response.json({ ...stats(player), change: 0, rated: false } satisfies PuzzleAnswer);
    const change = puzzleRatingChange(player, puzzle.rating, body.solved);
    const next: PuzzlePlayer = {
      ...player,
      rating: Math.max(100, player.rating + change),
      attempts: player.attempts + 1,
      solved: player.solved + (body.solved ? 1 : 0),
      seen: [...player.seen, puzzle.id].slice(-SEEN_KEPT),
    };
    await store.savePuzzlePlayer(next);
    return Response.json({ ...stats(next), change, rated: true } satisfies PuzzleAnswer);
  }, v);
}

/** The puzzle handlers for one variant and its puzzle set. */
export function puzzleApi(v: Variant, load: () => Promise<Puzzle[]>) {
  return { GET: () => puzzlesGET(v), POST: (req: Request) => puzzlesPOST(v, load, req) };
}
