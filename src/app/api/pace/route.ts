import { guarded } from "@/lib/api";
import { isPace, LAST_MILESTONE, type PaceSetting } from "@/lib/pace";
import { paceStore } from "@/lib/pace-store";
import { cleanLogin } from "@/lib/profile";

export const dynamic = "force-dynamic";

const refuse = (status: number, message: string) => Response.json({ error: { kind: "refused", message } }, { status });

/** The pace a student has set on this site: their own, or with `?login=` another student's. Null when none is set. */
export function GET(req: Request) {
  return guarded(async ({ login }) => {
    const asked = new URL(req.url).searchParams.get("login");
    const who = asked === null ? login : cleanLogin(asked);
    const store = paceStore();
    if (!who || !store) return Response.json(null);
    try {
      return Response.json(await store.get(who));
    } catch (err) {
      // The pace card is an extra: a database problem must not break the page it sits on.
      console.error("pace store failed", err instanceof Error ? err.message : err);
      return Response.json(null);
    }
  });
}

/** Save the signed-in student's own pace. The login comes from the session, never from the request. */
export function PUT(req: Request) {
  return guarded(async ({ login }) => {
    const body = (await req.json().catch(() => null)) as { pace?: unknown; milestone?: unknown } | null;
    const milestone = body?.milestone ?? null;
    const milestoneOk = milestone === null || (Number.isInteger(milestone) && (milestone as number) >= 0 && (milestone as number) <= LAST_MILESTONE);
    if (!body || !isPace(body.pace) || !milestoneOk) return refuse(400, "Pick one of the paces 8, 12, 15, 18, 22 or 24, and a milestone from 0 to 6.");
    const store = paceStore();
    if (!store) return refuse(503, "Pace can't be saved: no database is set up.");
    const setting: PaceSetting = { pace: body.pace, milestone: milestone as number | null };
    try {
      await store.set(login, setting);
    } catch (err) {
      console.error("pace store failed", err instanceof Error ? err.message : err);
      return refuse(503, "Pace can't be saved right now. Try again in a minute.");
    }
    return setting;
  });
}
