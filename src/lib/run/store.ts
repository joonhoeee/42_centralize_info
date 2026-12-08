// Where Black Hole Run scores are kept: each student's best game of each week. See src/lib/weekly-store.ts.
// The shared `rows` column holds the round the player reached.
import { weeklyStore, type WeeklyStore } from "../weekly-store";

/** The Black Hole Run score store, or null when no database is configured. */
export function runStore(): WeeklyStore | null {
  return weeklyStore("run_scores");
}
