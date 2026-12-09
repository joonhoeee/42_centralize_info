import { answer, cancel, checkIn, claimAbandoned, move, offer, resign, sideOf, type GameRecord, type Outcome } from "@/lib/chess/game";
import { chessRoute, refused, settled, write } from "@/lib/chess/load";
import type { ChessStore } from "@/lib/chess/store";
import { viewFor } from "@/lib/chess/view";

export const dynamic = "force-dynamic";

export type GameAction =
  | { action: "move"; uci: string; ply: number }
  | { action: "resign" }
  | { action: "cancel" }
  | { action: "claim" }
  | { action: "offer"; kind: "draw" | "takeback" }
  | { action: "answer"; accept: boolean };

type Ctx = { params: Promise<{ id: string }> };
const NOT_FOUND = "That game doesn't exist.";
const RETRIES = 3;
const isMember = (g: GameRecord, login: string) => g.creator === login || sideOf(g, login) !== null;

async function view(store: ChessStore, g: GameRecord, login: string, now: number) {
  const ratings = await store.ratings([g.creator, g.white, g.black].filter((x): x is string => Boolean(x)));
  return Response.json(viewFor(g, login, ratings, now));
}

/** GET /api/chess/games/:id — the game as you see it. For its players this is also the check-in that says the page is open. */
export function GET(_req: Request, { params }: Ctx) {
  return chessRoute(async (login, store, now) => {
    const found = await store.get((await params).id);
    if (!found || (!isMember(found, login) && found.status !== "waiting")) return refused(NOT_FOUND, 404);
    let g = await settled(store, found, now);
    if (isMember(g, login)) g = (await write(store, g, checkIn(g, login, now))) ?? g;
    return view(store, g, login, now);
  });
}

function apply(g: GameRecord, login: string, body: Partial<Record<string, unknown>>, now: number): Outcome | null {
  switch (body.action) {
    case "move":
      return typeof body.uci === "string" && typeof body.ply === "number" ? move(g, login, body.uci, body.ply, now) : null;
    case "resign":
      return resign(g, login, now);
    case "cancel":
      return cancel(g, login);
    case "claim":
      return claimAbandoned(g, login, now);
    case "offer":
      return body.kind === "draw" || body.kind === "takeback" ? offer(g, login, body.kind, now) : null;
    case "answer":
      return typeof body.accept === "boolean" ? answer(g, login, body.accept, now) : null;
    default:
      return null;
  }
}

/** POST /api/chess/games/:id {GameAction}: a move, resignation, offer, answer, claim, or cancelling your lobby. */
export function POST(req: Request, { params }: Ctx) {
  return chessRoute(async (login, store, now) => {
    const body = (await req.json().catch(() => null)) as Partial<Record<string, unknown>> | null;
    const id = (await params).id;
    // Check-ins also change the stored game, so losing a race usually means nothing that matters moved:
    // read it again and re-apply. A real change (a move) is caught by the action itself, e.g. the move's ply.
    for (let attempt = 0; attempt < RETRIES; attempt++) {
      const found = await store.get(id);
      if (!found || !isMember(found, login)) return refused(NOT_FOUND, 404);
      const g = checkIn(await settled(store, found, now), login, now);
      const outcome = body ? apply(g, login, body, now) : null;
      if (!outcome) return refused("That isn't something you can do in a game.");
      if (!outcome.ok) return refused(outcome.message, outcome.status);
      const stored = await write(store, g, outcome.game);
      if (stored) return view(store, stored, login, now);
    }
    return refused("The game changed. Try again.", 409);
  });
}
