import { puzzleApi } from "@/lib/chess/api";
import { loadPuzzles } from "@/lib/chess/puzzles";
import { CHESS } from "@/lib/chess/variant";

export type { PuzzleAnswer, PuzzleStats } from "@/lib/chess/api";
export const dynamic = "force-dynamic";

const api = puzzleApi(CHESS, loadPuzzles);
/** GET: your puzzle rating and stats. POST {id, solved} or {sprint}: a result. */
export const GET = api.GET;
export const POST = api.POST;
