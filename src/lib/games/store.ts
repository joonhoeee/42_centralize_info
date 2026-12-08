// Where posted scores are kept. The routes only know this small interface; the real one is a Postgres
// table at Neon (DATABASE_URL, set by Vercel's Neon integration), created the first time it is used.
import { neon } from "@neondatabase/serverless";
import type { Game, ScoreRow } from "./parse";

export type ScoreStore = {
  /** Everyone's score for one puzzle of one game, in no particular order. */
  board(game: Game, puzzle: number): Promise<ScoreRow[]>;
  /** Stores a score unless that person already has one for that puzzle. */
  add(row: ScoreRow, text: string): Promise<"added" | "exists">;
  /** The earliest post on record for a game: what its calendar is counted from. */
  anchor(game: Game): Promise<{ puzzle: number; postedAt: number } | null>;
  /** The highest puzzle number on record for a game. */
  latest(game: Game): Promise<number | null>;
};

type Db = { game: Game; puzzle: number; login: string; solved: boolean; value: number; hints: number; hard: boolean; posted_at: string | number };

function neonStore(url: string): ScoreStore {
  const sql = neon(url);
  let ready: Promise<unknown> | null = null;
  const table = () =>
    (ready ??= sql`
      CREATE TABLE IF NOT EXISTS scores (
        game text NOT NULL,
        puzzle integer NOT NULL,
        login text NOT NULL,
        solved boolean NOT NULL,
        value integer NOT NULL,
        hints integer NOT NULL DEFAULT 0,
        hard boolean NOT NULL DEFAULT false,
        share_text text NOT NULL,
        posted_at bigint NOT NULL,
        PRIMARY KEY (game, puzzle, login)
      )`.catch((err) => {
      ready = null; // try again on the next request
      throw err;
    }));
  return {
    async board(game, puzzle) {
      await table();
      const rows = (await sql`SELECT game, puzzle, login, solved, value, hints, hard, posted_at FROM scores WHERE game = ${game} AND puzzle = ${puzzle}`) as Db[];
      return rows.map((r) => ({ game: r.game, puzzle: r.puzzle, login: r.login, solved: r.solved, value: r.value, hints: r.hints, hard: r.hard, postedAt: Number(r.posted_at) }));
    },
    async add(row, text) {
      await table();
      const done = await sql`
        INSERT INTO scores (game, puzzle, login, solved, value, hints, hard, share_text, posted_at)
        VALUES (${row.game}, ${row.puzzle}, ${row.login}, ${row.solved}, ${row.value}, ${row.hints}, ${row.hard}, ${text}, ${row.postedAt})
        ON CONFLICT DO NOTHING RETURNING login`;
      return done.length ? "added" : "exists";
    },
    async anchor(game) {
      await table();
      const rows = (await sql`SELECT puzzle, posted_at FROM scores WHERE game = ${game} ORDER BY posted_at ASC LIMIT 1`) as Db[];
      return rows[0] ? { puzzle: rows[0].puzzle, postedAt: Number(rows[0].posted_at) } : null;
    },
    async latest(game) {
      await table();
      const rows = (await sql`SELECT max(puzzle) AS puzzle FROM scores WHERE game = ${game}`) as { puzzle: number | null }[];
      return rows[0]?.puzzle ?? null;
    },
  };
}

let store: ScoreStore | null = null;

/** The score store, or null when no database is configured (DATABASE_URL unset). */
export function scoreStore(): ScoreStore | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return (store ??= neonStore(url));
}
