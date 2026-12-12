import { errorResponse } from "@/lib/api";
import { isGame, parseShare } from "@/lib/games/parse";
import { rank, scoreLabel, todaysPuzzle } from "@/lib/games/rank";
import { scoreStore, type ScoreStore } from "@/lib/games/store";
import type { BoardGame } from "@/lib/games/boards";
import { runStore } from "@/lib/run/store";
import { rushStore } from "@/lib/rush/store";
import { requireSession } from "@/lib/session";
import { weekOf, weekTitle } from "@/lib/stack/rules";
import { stackStore } from "@/lib/stack/store";
import type { WeeklyRow } from "@/lib/weekly-store";
import { settled } from "@/lib/chess/load";
import { CHESS, XIANGQI, type Variant } from "@/lib/chess/variant";
import { PROVISIONAL_UNDER } from "@/lib/chess/rating";
import { loadPhotos } from "@/lib/ft/sources";

export const dynamic = "force-dynamic";

export type BoardEntry = { rank: number; login: string; photo: string | null; label: string; hard: boolean; mine: boolean };
type Unpictured = Omit<BoardEntry, "photo">;

/** Each entry with its student's photo, or null when the directory has none (or is not loaded yet). */
async function pictured(entries: Unpictured[]): Promise<BoardEntry[]> {
  if (!entries.length) return [];
  const photos = await loadPhotos();
  return entries.map((e) => ({ ...e, photo: photos.get(e.login) ?? null }));
}
/**
 * One game's board for one puzzle, or for one week of one of the dashboard's own weekly games (then `puzzle` and `today` are week numbers).
 * `puzzle` is null when nothing has ever been posted and today's number is unknown. `title` names what is shown.
 */
export type Board = { game: BoardGame; puzzle: number | null; today: number | null; title: string | null; entries: BoardEntry[] };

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

/** The dashboard's own games, ranked by the week: where each keeps its scores, and how a score reads on the board. */
const points = (r: WeeklyRow) => `${r.score.toLocaleString("en-US")} pts`;
const WEEKLY = {
  stack: { store: stackStore, label: points },
  run: { store: runStore, label: points },
  rush: { store: rushStore, label: (r: WeeklyRow) => `${r.score} wpm · ${r.rows}%` },
};
type WeeklyGame = keyof typeof WEEKLY;
const isWeekly = (game: unknown): game is WeeklyGame => typeof game === "string" && Object.hasOwn(WEEKLY, game);

/** A weekly board: each student's best score of one week, highest first; equal scores share a rank, earlier first. */
async function weeklyBoard(req: Request, game: WeeklyGame): Promise<Response> {
  const session = await requireSession();
  if (!session) return errorResponse("session");
  const store = WEEKLY[game].store();
  if (!store) return unavailable();
  try {
    const today = weekOf(Date.now());
    const asked = Number(new URL(req.url).searchParams.get("puzzle"));
    const week = Number.isInteger(asked) && asked > 0 && asked <= today ? asked : today;
    const rows = (await store.board(week)).sort((a, b) => b.score - a.score || a.at - b.at);
    const entries: Unpictured[] = [];
    rows.forEach((r, i) => {
      const rank = i > 0 && rows[i - 1].score === r.score ? entries[i - 1].rank : i + 1;
      entries.push({ rank, login: r.login, label: WEEKLY[game].label(r), hard: false, mine: r.login === session.login });
    });
    const board: Board = { game, puzzle: week, today, title: weekTitle(week), entries: await pictured(entries) };
    return Response.json(board);
  } catch (err) {
    console.error("leaderboard:", err instanceof Error ? err.message : err);
    return unavailable();
  }
}

/**
 * Chess (or Chinese chess) ratings, all-time: players with 10 or more rated games first, then the rest, each highest first.
 * Games that ran out of time while nobody was looking are settled first, so their results count.
 */
async function chessBoard(v: Variant): Promise<Response> {
  const session = await requireSession();
  if (!session) return errorResponse("session");
  const store = v.store();
  if (!store) return unavailable();
  try {
    const now = Date.now();
    for (const g of await store.unfinished()) await settled(store, g, now, v.rules);
    const rows = await store.ratings();
    const established = (r: { games: number }) => r.games >= PROVISIONAL_UNDER;
    rows.sort((a, b) => Number(established(b)) - Number(established(a)) || b.rating - a.rating || a.login.localeCompare(b.login));
    const entries: Unpictured[] = [];
    rows.forEach((r, i) => {
      const prev = rows[i - 1];
      const tied = prev && prev.rating === r.rating && established(prev) === established(r);
      const games = `${r.games} ${r.games === 1 ? "game" : "games"}`;
      const label = `${r.rating}${established(r) ? "" : "?"} · ${games} · ${r.wins}–${r.draws}–${r.losses}`;
      entries.push({ rank: tied ? entries[i - 1].rank : i + 1, login: r.login, label, hard: false, mine: r.login === session.login });
    });
    const board: Board = { game: v.name, puzzle: null, today: null, title: "Ratings", entries: await pictured(entries) };
    return Response.json(board);
  } catch (err) {
    console.error("leaderboard:", err instanceof Error ? err.message : err);
    return unavailable();
  }
}

/** GET /api/leaderboard?game=wordle[&puzzle=1234]: the board for today's puzzle, or the one asked for. */
export function GET(req: Request) {
  const asked = new URL(req.url).searchParams.get("game");
  if (asked === "chess") return chessBoard(CHESS);
  if (asked === "xiangqi") return chessBoard(XIANGQI);
  if (isWeekly(asked)) return weeklyBoard(req, asked);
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
      title: puzzle === null ? null : `Puzzle #${puzzle}`,
      entries: await pictured(entries.map((r) => ({ rank: r.rank, login: r.login, label: scoreLabel(r), hard: r.hard, mine: r.login === login }))),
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
