// Where 42 Stack scores are kept: one row per student per week, holding their best game of that week.
// A Postgres table at Neon (DATABASE_URL), created the first time it is used.
import { neon } from "@neondatabase/serverless";
import type { Result } from "./rules";

export type StackRow = { login: string; score: number; rows: number; plays: number; at: number };
export type StackStore = {
  /** Everyone's best score for one week, in no particular order. */
  board(week: number): Promise<StackRow[]>;
  /** Counts the game, and keeps it as the student's best of the week if it beats what they had. */
  submit(week: number, login: string, result: Result, at: number): Promise<{ best: number; improved: boolean }>;
};

function neonStore(url: string): StackStore {
  const sql = neon(url);
  let ready: Promise<unknown> | null = null;
  const table = () =>
    (ready ??= sql`
      CREATE TABLE IF NOT EXISTS stack_scores (
        week integer NOT NULL,
        login text NOT NULL,
        score integer NOT NULL,
        rows integer NOT NULL,
        plays integer NOT NULL DEFAULT 1,
        at bigint NOT NULL,
        PRIMARY KEY (week, login)
      )`.catch((err) => {
      ready = null; // try again on the next request
      throw err;
    }));
  return {
    async board(week) {
      await table();
      const rows = (await sql`SELECT login, score, rows, plays, at FROM stack_scores WHERE week = ${week}`) as (Omit<StackRow, "at"> & { at: string | number })[];
      return rows.map((r) => ({ login: r.login, score: r.score, rows: r.rows, plays: r.plays, at: Number(r.at) }));
    },
    async submit(week, login, result, at) {
      await table();
      const before = (await sql`SELECT score FROM stack_scores WHERE week = ${week} AND login = ${login}`) as { score: number }[];
      // One statement, so two games finishing together cannot lose the better one.
      const after = (await sql`
        INSERT INTO stack_scores (week, login, score, rows, plays, at)
        VALUES (${week}, ${login}, ${result.score}, ${result.rows}, 1, ${at})
        ON CONFLICT (week, login) DO UPDATE SET
          plays = stack_scores.plays + 1,
          rows = CASE WHEN EXCLUDED.score > stack_scores.score THEN EXCLUDED.rows ELSE stack_scores.rows END,
          at = CASE WHEN EXCLUDED.score > stack_scores.score THEN EXCLUDED.at ELSE stack_scores.at END,
          score = GREATEST(stack_scores.score, EXCLUDED.score)
        RETURNING score`) as { score: number }[];
      const best = after[0].score;
      return { best, improved: !before.length || best > before[0].score };
    },
  };
}

let store: StackStore | null = null;

/** The 42 Stack score store, or null when no database is configured (DATABASE_URL unset). */
export function stackStore(): StackStore | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return (store ??= neonStore(url));
}
