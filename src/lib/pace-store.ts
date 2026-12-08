// Where each student's pace is kept: one row per login in Postgres at Neon (DATABASE_URL), created on first use.
// 42 does not publish a student's pace, so this is only what they told this site.
import { neon } from "@neondatabase/serverless";
import { isPace, type PaceSetting } from "./pace";

export type PaceStore = {
  get(login: string): Promise<PaceSetting | null>;
  set(login: string, setting: PaceSetting): Promise<void>;
};

let store: PaceStore | null = null;

function neonStore(url: string): PaceStore {
  const sql = neon(url);
  let ready: Promise<unknown> | null = null;
  const made = () =>
    (ready ??= sql.query(`CREATE TABLE IF NOT EXISTS paces (login text PRIMARY KEY, pace integer NOT NULL, milestone integer)`).catch((err) => {
      ready = null; // try again on the next request
      throw err;
    }));
  return {
    async get(login) {
      await made();
      const rows = (await sql.query(`SELECT pace, milestone FROM paces WHERE login = $1`, [login])) as { pace: number; milestone: number | null }[];
      const row = rows[0];
      return row && isPace(row.pace) ? { pace: row.pace, milestone: row.milestone } : null;
    },
    async set(login, setting) {
      await made();
      await sql.query(
        `INSERT INTO paces (login, pace, milestone) VALUES ($1, $2, $3)
         ON CONFLICT (login) DO UPDATE SET pace = EXCLUDED.pace, milestone = EXCLUDED.milestone`,
        [login, setting.pace, setting.milestone],
      );
    },
  };
}

/** The pace store, or null when no database is configured (DATABASE_URL unset). */
export function paceStore(): PaceStore | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return (store ??= neonStore(url));
}
