import { errorResponse } from "@/lib/api";
import { plausibleRush, practiceRun, rushScore } from "@/lib/rush/rules";
import { rushStore } from "@/lib/rush/store";
import { requireSession } from "@/lib/session";
import { weekOf } from "@/lib/stack/rules";

export const dynamic = "force-dynamic";

const fail = (kind: string, message: string, status: number) => Response.json({ error: { kind, message } }, { status });

/**
 * POST /api/rush/score {duration: 30, chars, keystrokes, correct}: record a finished ranked run for the signed-in person, in the
 * current week. WPM and accuracy are worked out here from the counts; any score the page sends is ignored.
 */
export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) return errorResponse("session");
  const result: unknown = await req.json().catch(() => null);
  if (practiceRun(result)) return fail("refused", "Only 30-second runs go on the leaderboard.", 400);
  if (!plausibleRush(result)) return fail("refused", "That score can't have come from the game.", 400);
  const store = rushStore();
  if (!store) return fail("upstream", "The leaderboard is unavailable right now.", 503);
  try {
    const now = Date.now();
    const week = weekOf(now);
    const { wpm, accuracy } = rushScore(result);
    const saved = await store.submit(week, session.login, { score: wpm, rows: accuracy }, now);
    return Response.json({ week, ...saved, wpm, accuracy }, { status: 201 });
  } catch (err) {
    console.error("rush score:", err instanceof Error ? err.message : err);
    return fail("upstream", "The leaderboard is unavailable right now.", 503);
  }
}
