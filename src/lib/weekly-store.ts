// Weekly best scores for the dashboard's own games: one row per student per week, holding their best game.
// Each game has its own Postgres table at Neon (DATABASE_URL), all of the same shape, created on first use.
import { neon } from "@neondatabase/serverless";

/** `rows` is the game's second number: rows cleared in 42 Stack, round reached in Black Hole Run, accuracy (%) in Moulinette Rush. */
export type WeeklyRow = { login: string; score: number; rows: number; plays: number; at: number };
export type WeeklyStore = {
  /** Everyone's best score for one week, in no particular order. */
  board(week: number): Promise<WeeklyRow[]>;
  /** Counts the game, and keeps it as the student's best of the week if it beats what they had. */
  submit(week: number, login: string, result: { score: number; rows: number }, at: number): Promise<{ best: number; improved: boolean }>;
};

// Table names go into the SQL text itself, so they come only from this list and never from a request.
type Table = "stack_scores" | "run_scores" | "rush_scores";
const stores = new Map<Table, WeeklyStore>();

function neonStore(url: string, table: Table): WeeklyStore {
  const sql = neon(url);
  let ready: Promise<unknown> | null = null;
  const made = () =>
    (ready ??= sql
      .query(
        `CREATE TABLE IF NOT EXISTS ${table} (
          week integer NOT NULL,
          login text NOT NULL,
          score integer NOT NULL,
          rows integer NOT NULL,
          plays integer NOT NULL DEFAULT 1,
          at bigint NOT NULL,
          PRIMARY KEY (week, login)
        )`,
      )
      .catch((err) => {
        ready = null; // try again on the next request
        throw err;
      }));
  return {
    async board(week) {
      await made();
      const rows = (await sql.query(`SELECT login, score, rows, plays, at FROM ${table} WHERE week = $1`, [week])) as (Omit<WeeklyRow, "at"> & { at: string | number })[];
      return rows.map((r) => ({ login: r.login, score: r.score, rows: r.rows, plays: r.plays, at: Number(r.at) }));
    },
    async submit(week, login, result, at) {
      await made();
      const before = (await sql.query(`SELECT score FROM ${table} WHERE week = $1 AND login = $2`, [week, login])) as { score: number }[];
      // One statement, so two games finishing together cannot lose the better one.
      const after = (await sql.query(
        `INSERT INTO ${table} (week, login, score, rows, plays, at)
         VALUES ($1, $2, $3, $4, 1, $5)
         ON CONFLICT (week, login) DO UPDATE SET
           plays = ${table}.plays + 1,
           rows = CASE WHEN EXCLUDED.score > ${table}.score THEN EXCLUDED.rows ELSE ${table}.rows END,
           at = CASE WHEN EXCLUDED.score > ${table}.score THEN EXCLUDED.at ELSE ${table}.at END,
           score = GREATEST(${table}.score, EXCLUDED.score)
         RETURNING score`,
        [week, login, result.score, result.rows, at],
      )) as { score: number }[];
      const best = after[0].score;
      return { best, improved: !before.length || best > before[0].score };
    },
  };
}

/** The weekly score store for one game's table, or null when no database is configured (DATABASE_URL unset). */
export function weeklyStore(table: Table): WeeklyStore | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  let store = stores.get(table);
  if (!store) stores.set(table, (store = neonStore(url, table)));
  return store;
}
