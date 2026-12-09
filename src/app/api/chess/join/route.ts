import { join } from "@/lib/chess/game";
import { activeGame, ALREADY_OPEN, chessRoute, refused, settled, write } from "@/lib/chess/load";
import { viewFor } from "@/lib/chess/view";

export const dynamic = "force-dynamic";

const GONE = "That lobby doesn't exist or has closed.";

/** POST /api/chess/join {id} or {code}: take the empty seat in a lobby, which starts the game. */
export function POST(req: Request) {
  return chessRoute(async (login, store, now) => {
    const body = (await req.json().catch(() => null)) as { id?: unknown; code?: unknown } | null;
    const found =
      typeof body?.id === "string" ? await store.get(body.id) : typeof body?.code === "string" ? await store.byCode(body.code.trim().toUpperCase()) : null;
    if (!found) return refused(GONE, 404);
    const lobby = await settled(store, found, now);
    if (lobby.status === "cancelled") return refused(GONE, 404);
    if (lobby.creator !== login && lobby.status === "waiting" && (await activeGame(store, login, now))) return refused(ALREADY_OPEN, 409);
    const outcome = join(lobby, login, now, Math.random);
    if (!outcome.ok) return refused(outcome.message, outcome.status);
    const stored = await write(store, lobby, outcome.game);
    if (!stored) return refused("Someone else already joined that lobby.", 409);
    return Response.json(viewFor(stored, login, await store.ratings([stored.white!, stored.black!]), now));
  });
}
