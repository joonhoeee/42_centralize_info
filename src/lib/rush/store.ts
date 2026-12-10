// Where Moulinette Rush scores are kept: each student's best run of each week. See src/lib/weekly-store.ts.
// The shared `score` column holds WPM, and `rows` holds that run's accuracy, as a whole percent.
import { weeklyStore, type WeeklyStore } from "../weekly-store";

/** The Moulinette Rush score store, or null when no database is configured. */
export function rushStore(): WeeklyStore | null {
  return weeklyStore("rush_scores");
}
