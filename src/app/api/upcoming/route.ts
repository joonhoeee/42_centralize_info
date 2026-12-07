import { guarded } from "@/lib/api";
import { loadUpcoming } from "@/lib/ft/sources";

export const dynamic = "force-dynamic";

/** Future KL events and exams, soonest first. */
export function GET() {
  return guarded(() => loadUpcoming());
}
