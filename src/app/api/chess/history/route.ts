import { chessRoute, refused } from "@/lib/chess/load";
import { historyOf, parseComputerGame, type HistoryEntry } from "@/lib/chess/history";

export const dynamic = "force-dynamic";

/** How many of each kind of game the history shows. */
const LIMIT = 200;

export type HistoryList = { games: HistoryEntry[] };

/** GET /api/chess/history: your finished games, live and against the computer, newest first. */
export function GET() {
  return chessRoute(async (login, store) => {
    const [live, computer] = await Promise.all([store.finished(login, LIMIT), store.computerGames(login, LIMIT)]);
    const body: HistoryList = { games: historyOf(login, live, computer) };
    return Response.json(body);
  });
}

/** POST /api/chess/history {id, level, side, moves, resigned}: keep a finished game against the computer. */
export function POST(req: Request) {
  return chessRoute(async (login, store, now) => {
    const game = parseComputerGame(await req.json().catch(() => null));
    if (!game) return refused("That isn't a finished game against the computer.");
    await store.saveComputerGame({ ...game, login, endedAt: now });
    return new Response(null, { status: 201 });
  });
}
