import { errorResponse } from "@/lib/api";
import { requireSession } from "@/lib/session";
import { plausible, weekOf } from "@/lib/stack/rules";
import { stackStore } from "@/lib/stack/store";

export const dynamic = "force-dynamic";

const fail = (kind: string, message: string, status: number) => Response.json({ error: { kind, message } }, { status });

/** POST /api/stack/score {score, rows, placed, ms}: record a finished game for the signed-in person, in the current week. */
export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) return errorResponse("session");
  const result: unknown = await req.json().catch(() => null);
  if (!plausible(result)) return fail("refused", "That score can't have come from the game.", 400);
  const store = stackStore();
  if (!store) return fail("upstream", "The leaderboard is unavailable right now.", 503);
  try {
    const now = Date.now();
    const week = weekOf(now);
    const { score, rows, placed, ms } = result;
    return Response.json({ week, ...(await store.submit(week, session.login, { score, rows, placed, ms }, now)) }, { status: 201 });
  } catch (err) {
    console.error("stack score:", err instanceof Error ? err.message : err);
    return fail("upstream", "The leaderboard is unavailable right now.", 503);
  }
}
