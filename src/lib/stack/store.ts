// Where 42 Stack scores are kept: each student's best game of each week. See src/lib/weekly-store.ts.
import { weeklyStore, type WeeklyRow, type WeeklyStore } from "../weekly-store";

export type StackRow = WeeklyRow;
export type StackStore = WeeklyStore;

/** The 42 Stack score store, or null when no database is configured. */
export function stackStore(): StackStore | null {
  return weeklyStore("stack_scores");
}
