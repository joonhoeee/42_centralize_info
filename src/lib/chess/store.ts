// Where chess games and ratings are kept: two Postgres tables at Neon (DATABASE_URL), created on first use.
// Every write of a game checks its version, so two requests racing on one game cannot both win.
import { neon } from "@neondatabase/serverless";
import type { GameRecord } from "./game";
import type { ComputerGameRecord } from "./history";
import type { PuzzlePlayer } from "./puzzles";
import { eloChange, START_RATING, type RatingRow } from "./rating";

export type ChessStore = {
  get(id: string): Promise<GameRecord | null>;
  byCode(code: string): Promise<GameRecord | null>;
  /** The waiting or playing game this login is in, if any. */
  active(login: string): Promise<GameRecord | null>;
  /** Waiting public lobbies. */
  open(): Promise<GameRecord[]>;
  /** Every waiting or playing game, so time can be applied to them. */
  unfinished(): Promise<GameRecord[]>;
  create(g: GameRecord): Promise<void>;
  /** Writes `g` only if the stored version is still `g.version`; false means someone else wrote first. */
  save(g: GameRecord): Promise<boolean>;
  /** Saves a finished rated game and both rating changes together, or neither. */
  finishRated(g: GameRecord, change: { w: number; b: number }, scoreW: 1 | 0.5 | 0): Promise<boolean>;
  ratings(logins?: string[]): Promise<RatingRow[]>;
  /** This login's finished live games, newest first. */
  finished(login: string, limit: number): Promise<GameRecord[]>;
  /** Keeps a finished game against the computer. Sending the same id again changes nothing. */
  saveComputerGame(r: ComputerGameRecord): Promise<void>;
  /** This login's games against the computer, newest first. */
  computerGames(login: string, limit: number): Promise<ComputerGameRecord[]>;
  /** A login's puzzle rating and progress; null before their first puzzle. */
  puzzlePlayer(login: string): Promise<PuzzlePlayer | null>;
  savePuzzlePlayer(p: PuzzlePlayer): Promise<void>;
};

/**
 * Stores `after` if it differs from `before`. A rated game that has just ended has its rating
 * changes worked out and written with it. Returns false when another request changed the game first.
 */
export async function commit(store: ChessStore, before: GameRecord, after: GameRecord): Promise<boolean> {
  if (after === before) return true;
  const justEnded = after.status === "over" && before.status !== "over";
  if (!justEnded || !after.settings.rated || !after.result || !after.white || !after.black) return store.save(after);
  const rows = await store.ratings([after.white, after.black]);
  const row = (login: string) => rows.find((r) => r.login === login) ?? { rating: START_RATING, games: 0 };
  const scoreW = after.result.winner === "w" ? 1 : after.result.winner === "b" ? 0 : 0.5;
  const { a, b } = eloChange(row(after.white), row(after.black), scoreW);
  const change = { w: a, b };
  return store.finishRated({ ...after, ratingChange: change }, change, scoreW);
}

type Row = { state: GameRecord; version: number };
const record = (r: Row): GameRecord => ({ ...r.state, version: r.version });
const playersOf = (g: GameRecord) => [...new Set([g.creator, g.white, g.black].filter((x): x is string => Boolean(x)))];

/** `prefix` names the tables: "chess" for chess_games, chess_ratings, …; "xiangqi" for Chinese chess. */
function neonStore(url: string, prefix: "chess" | "xiangqi"): ChessStore {
  const sql = neon(url);
  let ready: Promise<unknown> | null = null;
  const made = () =>
    (ready ??= (async () => {
      await sql.query(`CREATE TABLE IF NOT EXISTS ${prefix}_games (
        id text PRIMARY KEY,
        code text UNIQUE,
        status text NOT NULL,
        visibility text NOT NULL,
        players text[] NOT NULL,
        state jsonb NOT NULL,
        version integer NOT NULL,
        updated_at bigint NOT NULL
      )`);
      await sql.query(`CREATE TABLE IF NOT EXISTS ${prefix}_ratings (
        login text PRIMARY KEY,
        rating integer NOT NULL,
        games integer NOT NULL,
        wins integer NOT NULL,
        draws integer NOT NULL,
        losses integer NOT NULL
      )`);
      await sql.query(`CREATE TABLE IF NOT EXISTS ${prefix}_computer_games (
        id text PRIMARY KEY,
        login text NOT NULL,
        state jsonb NOT NULL,
        ended_at bigint NOT NULL
      )`);
      await sql.query(`CREATE INDEX IF NOT EXISTS ${prefix}_computer_games_login ON ${prefix}_computer_games (login, ended_at DESC)`);
      await sql.query(`CREATE TABLE IF NOT EXISTS ${prefix}_puzzle_players (
        login text PRIMARY KEY,
        state jsonb NOT NULL
      )`);
    })().catch((err) => {
      ready = null; // try again on the next request
      throw err;
    }));
  const many = async (where: string, params: unknown[]) => {
    await made();
    return ((await sql.query(`SELECT state, version FROM ${prefix}_games WHERE ${where}`, params)) as Row[]).map(record);
  };
  const one = async (where: string, params: unknown[]) => (await many(where, params))[0] ?? null;
  const update = `UPDATE ${prefix}_games SET state = $3::jsonb, status = $4, players = $5::text[], updated_at = $6, version = version + 1
                  WHERE id = $1 AND version = $2 RETURNING id`;
  const updateParams = (g: GameRecord) => [g.id, g.version, JSON.stringify(g), g.status, playersOf(g), Date.now()];

  return {
    get: (id) => one(`id = $1`, [id]),
    byCode: (code) => one(`code = $1`, [code]),
    active: (login) => one(`$1 = ANY(players) AND status IN ('waiting', 'playing') ORDER BY updated_at DESC LIMIT 1`, [login]),
    open: () => many(`status = 'waiting' AND visibility = 'public' ORDER BY updated_at`, []),
    unfinished: () => many(`status IN ('waiting', 'playing')`, []),
    async create(g) {
      await made();
      await sql.query(
        `INSERT INTO ${prefix}_games (id, code, status, visibility, players, state, version, updated_at)
         VALUES ($1, $2, $3, $4, $5::text[], $6::jsonb, 0, $7)`,
        [g.id, g.code, g.status, g.settings.visibility, playersOf(g), JSON.stringify({ ...g, version: 0 }), Date.now()],
      );
    },
    async save(g) {
      await made();
      return ((await sql.query(update, updateParams(g))) as unknown[]).length === 1;
    },
    async finishRated(g, change, scoreW) {
      await made();
      const tally = (score: number) => [score === 1 ? 1 : 0, score === 0.5 ? 1 : 0, score === 0 ? 1 : 0];
      // One statement: the rating rows are only written if the game's versioned update matched.
      const done = (await sql.query(
        `WITH g AS (${update})
         INSERT INTO ${prefix}_ratings (login, rating, games, wins, draws, losses)
         SELECT v.login, ${START_RATING} + v.delta, 1, v.w, v.d, v.l
         FROM (VALUES ($7::text, $8::int, $9::int, $10::int, $11::int), ($12::text, $13::int, $14::int, $15::int, $16::int)) AS v(login, delta, w, d, l), g
         ON CONFLICT (login) DO UPDATE SET
           rating = ${prefix}_ratings.rating + EXCLUDED.rating - ${START_RATING},
           games = ${prefix}_ratings.games + 1,
           wins = ${prefix}_ratings.wins + EXCLUDED.wins,
           draws = ${prefix}_ratings.draws + EXCLUDED.draws,
           losses = ${prefix}_ratings.losses + EXCLUDED.losses
         RETURNING login`,
        [...updateParams(g), g.white, change.w, ...tally(scoreW), g.black, change.b, ...tally(1 - scoreW)],
      )) as unknown[];
      return done.length === 2;
    },
    finished: (login, limit) => many(`$1 = ANY(players) AND status = 'over' ORDER BY updated_at DESC LIMIT $2`, [login, limit]),
    async saveComputerGame(r) {
      await made();
      await sql.query(`INSERT INTO ${prefix}_computer_games (id, login, state, ended_at) VALUES ($1, $2, $3::jsonb, $4) ON CONFLICT (id) DO NOTHING`, [
        r.id,
        r.login,
        JSON.stringify(r),
        r.endedAt,
      ]);
    },
    async computerGames(login, limit) {
      await made();
      const rows = (await sql.query(`SELECT state FROM ${prefix}_computer_games WHERE login = $1 ORDER BY ended_at DESC LIMIT $2`, [login, limit])) as {
        state: ComputerGameRecord;
      }[];
      return rows.map((r) => r.state);
    },
    async puzzlePlayer(login) {
      await made();
      const rows = (await sql.query(`SELECT state FROM ${prefix}_puzzle_players WHERE login = $1`, [login])) as { state: PuzzlePlayer }[];
      return rows[0]?.state ?? null;
    },
    async savePuzzlePlayer(p) {
      await made();
      await sql.query(`INSERT INTO ${prefix}_puzzle_players (login, state) VALUES ($1, $2::jsonb) ON CONFLICT (login) DO UPDATE SET state = EXCLUDED.state`, [
        p.login,
        JSON.stringify(p),
      ]);
    },
    async ratings(logins) {
      await made();
      const rows = logins
        ? await sql.query(`SELECT login, rating, games, wins, draws, losses FROM ${prefix}_ratings WHERE login = ANY($1::text[])`, [logins])
        : await sql.query(`SELECT login, rating, games, wins, draws, losses FROM ${prefix}_ratings`);
      return rows as RatingRow[];
    },
  };
}

let shared: ChessStore | null = null;
/** The chess store, or null when no database is configured. */
export function chessStore(): ChessStore | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return (shared ??= neonStore(url, "chess"));
}

let sharedXiangqi: ChessStore | null = null;
/** The Chinese chess store (its own xiangqi_* tables), or null when no database is configured. */
export function xiangqiStore(): ChessStore | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return (sharedXiangqi ??= neonStore(url, "xiangqi"));
}
