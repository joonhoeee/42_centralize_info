import { chessRoute, refused } from "@/lib/chess/load";
import { PUZZLE_START_RATING, SEEN_KEPT, loadPuzzles, puzzleRatingChange, type PuzzlePlayer } from "@/lib/chess/puzzles";

export const dynamic = "force-dynamic";

export type PuzzleStats = Omit<PuzzlePlayer, "login">;
export type PuzzleAnswer = PuzzleStats & { change: number; rated: boolean };

const fresh = (login: string): PuzzlePlayer => ({ login, rating: PUZZLE_START_RATING, attempts: 0, solved: 0, bestSprint: 0, seen: [] });
const stats = (p: PuzzlePlayer): PuzzleStats => ({ rating: p.rating, attempts: p.attempts, solved: p.solved, bestSprint: p.bestSprint, seen: p.seen });

/** GET /api/chess/puzzles: your puzzle rating, counts, best sprint and recently seen puzzles. */
export function GET() {
  return chessRoute(async (login, store) => Response.json(stats((await store.puzzlePlayer(login)) ?? fresh(login))));
}

/**
 * POST /api/chess/puzzles
 *  {id, solved}: a rated puzzle finished. The rating only moves the first time a puzzle is played.
 *  {sprint: score}: a sprint finished; kept if it beats your best.
 */
export function POST(req: Request) {
  return chessRoute(async (login, store) => {
    const body = (await req.json().catch(() => null)) as { id?: unknown; solved?: unknown; sprint?: unknown } | null;
    const player = (await store.puzzlePlayer(login)) ?? fresh(login);
    if (body && typeof body.sprint === "number" && Number.isInteger(body.sprint) && body.sprint >= 0 && body.sprint <= 500) {
      const next = { ...player, bestSprint: Math.max(player.bestSprint, body.sprint) };
      await store.savePuzzlePlayer(next);
      return Response.json({ ...stats(next), change: 0, rated: false } satisfies PuzzleAnswer);
    }
    if (!body || typeof body.id !== "string" || typeof body.solved !== "boolean") return refused("Send a puzzle id and whether it was solved.");
    const puzzle = (await loadPuzzles()).find((p) => p.id === body.id);
    if (!puzzle) return refused("There's no puzzle with that id.");
    if (player.seen.includes(puzzle.id)) return Response.json({ ...stats(player), change: 0, rated: false } satisfies PuzzleAnswer);
    const change = puzzleRatingChange(player, puzzle.rating, body.solved);
    const next: PuzzlePlayer = {
      ...player,
      rating: Math.max(100, player.rating + change),
      attempts: player.attempts + 1,
      solved: player.solved + (body.solved ? 1 : 0),
      seen: [...player.seen, puzzle.id].slice(-SEEN_KEPT),
    };
    await store.savePuzzlePlayer(next);
    return Response.json({ ...stats(next), change, rated: true } satisfies PuzzleAnswer);
  });
}
