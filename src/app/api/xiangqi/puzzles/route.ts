import { puzzleApi } from "@/lib/chess/api";
import { XIANGQI } from "@/lib/chess/variant";
import { loadXqPuzzles } from "@/lib/xiangqi/puzzles";

export const dynamic = "force-dynamic";

const api = puzzleApi(XIANGQI, loadXqPuzzles);
/** GET: your Chinese chess puzzle rating and stats. POST {id, solved} or {sprint}: a result. */
export const GET = api.GET;
export const POST = api.POST;
