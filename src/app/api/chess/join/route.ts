import { join, sideOf } from "@/lib/chess/game";
import { activeGame, ALREADY_OPEN, chessRoute, refused, settled, write } from "@/lib/chess/load";
import { viewFor } from "@/lib/chess/view";

export const dynamic = "force-dynamic";

const GONE = "That lobby doesn't exist or has closed.";
const RETRIES = 3;

/**
 * POST /api/chess/join {id} or {code}: take the empty seat in a lobby, which starts the game.
 * Asking again once you are in the game (a refresh, the link opened twice) just returns the game.
 */
export function POST(req: Request) {
  return chessRoute(async (login, store, now) => {
    const body = (await req.json().catch(() => null)) as { id?: unknown; code?: unknown } | null;
    const find = () =>
      typeof body?.id === "string" ? store.get(body.id) : typeof body?.code === "string" ? store.byCode(body.code.trim().toUpperCase()) : Promise.resolve(null);
    const respond = async (g: NonNullable<Awaited<ReturnType<typeof find>>>) =>
      Response.json(viewFor(g, login, await store.ratings([g.white!, g.black!]), now));

    // The creator's waiting page checks in every few seconds, which also changes the stored lobby,
    // so a lost race is usually not a real one: read again and try once more.
    for (let attempt = 0; attempt < RETRIES; attempt++) {
      const found = await find();
      if (!found) return refused(GONE, 404);
      const lobby = await settled(store, found, now);
      if (lobby.status === "cancelled") return refused(GONE, 404);
      if (lobby.status !== "waiting" && sideOf(lobby, login)) return respond(lobby);
      if (lobby.creator !== login && lobby.status === "waiting" && (await activeGame(store, login, now))) return refused(ALREADY_OPEN, 409);
      const outcome = join(lobby, login, now, Math.random);
      if (!outcome.ok) return refused(outcome.message, outcome.status);
      const stored = await write(store, lobby, outcome.game);
      if (stored) return respond(stored);
    }
    return refused("Someone else already joined that lobby.", 409);
  });
}
