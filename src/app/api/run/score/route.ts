import { errorResponse } from "@/lib/api";
import { plausibleRun } from "@/lib/run/rules";
import { runStore } from "@/lib/run/store";
import { requireSession } from "@/lib/session";
import { weekOf } from "@/lib/stack/rules";

export const dynamic = "force-dynamic";

const fail = (kind: string, message: string, status: number) => Response.json({ error: { kind, message } }, { status });

/** POST /api/run/score {score, round, ticks, ms}: record a finished game for the signed-in person, in the current week. */
export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) return errorResponse("session");
  const result: unknown = await req.json().catch(() => null);
  if (!plausibleRun(result)) return fail("refused", "That score can't have come from the game.", 400);
  const store = runStore();
  if (!store) return fail("upstream", "The leaderboard is unavailable right now.", 503);
  try {
    const now = Date.now();
    const week = weekOf(now);
    return Response.json({ week, ...(await store.submit(week, session.login, { score: result.score, rows: result.round }, now)) }, { status: 201 });
  } catch (err) {
    console.error("run score:", err instanceof Error ? err.message : err);
    return fail("upstream", "The leaderboard is unavailable right now.", 503);
  }
}
