import { errorResponse } from "@/lib/api";
import { isGame, parseShare, type Game } from "@/lib/games/parse";
import { rank, scoreLabel, todaysPuzzle } from "@/lib/games/rank";
import { scoreStore, type ScoreStore } from "@/lib/games/store";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export type BoardEntry = { rank: number; login: string; label: string; hard: boolean; mine: boolean };
/** One game's board for one puzzle. `puzzle` is null when nothing has ever been posted and today's number is unknown. */
export type Board = { game: Game; puzzle: number | null; today: number | null; entries: BoardEntry[] };

const refused = (message: string, status = 400) => Response.json({ error: { kind: "refused", message } }, { status });
const unavailable = () => Response.json({ error: { kind: "upstream", message: "The leaderboard is unavailable right now." } }, { status: 503 });

/** Signed in, a store configured, and any database trouble turned into the leaderboard's own message. */
async function withStore(handler: (login: string, store: ScoreStore) => Promise<Response>): Promise<Response> {
  const session = await requireSession();
  if (!session) return errorResponse("session");
  const store = scoreStore();
  if (!store) return unavailable();
  try {
    return await handler(session.login, store);
  } catch (err) {
    console.error("leaderboard:", err instanceof Error ? err.message : err);
    return unavailable();
  }
}

/** GET /api/leaderboard?game=wordle[&puzzle=1234]: the board for today's puzzle, or the one asked for. */
export function GET(req: Request) {
  return withStore(async (login, store) => {
    const params = new URL(req.url).searchParams;
    const game = params.get("game");
    if (!isGame(game)) return refused("Unknown game.");
    const today = todaysPuzzle(game, Date.now(), await store.anchor(game));
    const asked = Number(params.get("puzzle"));
    const puzzle = Number.isInteger(asked) && asked > 0 ? asked : (today ?? (await store.latest(game)));
    const entries = puzzle === null ? [] : rank(game, await store.board(game, puzzle));
    const board: Board = {
      game,
      puzzle,
      today,
      entries: entries.map((r) => ({ rank: r.rank, login: r.login, label: scoreLabel(r), hard: r.hard, mine: r.login === login })),
    };
    return Response.json(board);
  });
}

/** POST /api/leaderboard {text}: put the signed-in person's score on the board. Who they are comes from the session only. */
export function POST(req: Request) {
  return withStore(async (login, store) => {
    const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
    const parsed = parseShare(typeof body?.text === "string" ? body.text : "");
    if (!parsed.ok) return refused(parsed.message);
    const { score } = parsed;
    const now = Date.now();
    const today = todaysPuzzle(score.game, now, await store.anchor(score.game));
    if (today !== null && Math.abs(score.puzzle - today) > 1) {
      return refused(`That is puzzle #${score.puzzle}, and today's is #${today}. Only today's puzzle can be posted.`);
    }
    const result = await store.add({ ...score, login, postedAt: now }, body!.text as string);
    if (result === "exists") return refused(`You have already posted a score for puzzle #${score.puzzle}.`, 409);
    return Response.json({ game: score.game, puzzle: score.puzzle }, { status: 201 });
  });
}
