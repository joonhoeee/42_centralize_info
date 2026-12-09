import { newCode, newLobby } from "@/lib/chess/game";
import { activeGame, ALREADY_OPEN, chessRoute, refused, settled } from "@/lib/chess/load";
import { playerView, viewFor } from "@/lib/chess/view";
import { parseSettings, type TimeControl } from "@/lib/chess/settings";

export const dynamic = "force-dynamic";

export type LobbyItem = {
  id: string;
  creator: string;
  rating: number;
  provisional: boolean;
  time: TimeControl;
  rated: boolean;
  /** The side the person joining would play. */
  joinerSide: "white" | "black" | "random";
};
export type LobbyList = { lobbies: LobbyItem[]; mine: { id: string; status: "waiting" | "playing" } | null };

/** GET /api/chess/lobbies: open public lobbies made by others, and the lobby or game you are in, if any. */
export function GET() {
  return chessRoute(async (login, store, now) => {
    const open = [];
    for (const g of await store.open()) {
      if (g.creator === login) continue;
      const s = await settled(store, g, now);
      if (s.status === "waiting") open.push(s);
    }
    const ratings = await store.ratings(open.map((g) => g.creator));
    const lobbies: LobbyItem[] = open.map((g) => {
      const p = playerView(g.creator, ratings);
      const side = g.settings.side;
      return {
        id: g.id,
        creator: g.creator,
        rating: p.rating,
        provisional: p.provisional,
        time: g.settings.time,
        rated: g.settings.rated,
        joinerSide: side === "random" ? "random" : side === "w" ? "black" : "white",
      };
    });
    const mine = await activeGame(store, login, now);
    const body: LobbyList = { lobbies, mine: mine ? { id: mine.id, status: mine.status as "waiting" | "playing" } : null };
    return Response.json(body);
  });
}

/** POST /api/chess/lobbies {settings}: open a lobby. Private ones get a code to share. */
export function POST(req: Request) {
  return chessRoute(async (login, store, now) => {
    const settings = parseSettings(await req.json().catch(() => null));
    if (!settings) return refused("Those lobby settings aren't possible.");
    if (await activeGame(store, login, now)) return refused(ALREADY_OPEN, 409);
    const make = () => newLobby(crypto.randomUUID(), login, settings, settings.visibility === "private" ? newCode(Math.random) : null, now);
    let lobby = make();
    try {
      await store.create(lobby);
    } catch {
      lobby = make(); // a code clash is the likely cause: one more try with a fresh code
      await store.create(lobby);
    }
    return Response.json(viewFor(lobby, login, await store.ratings([login]), now), { status: 201 });
  });
}
