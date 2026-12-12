import { liveApi } from "@/lib/chess/api";
import { XIANGQI } from "@/lib/chess/variant";

export type { GameAction } from "@/lib/chess/api";
export const dynamic = "force-dynamic";

const api = liveApi(XIANGQI).game;
/** GET: the game as you see it (and your check-in). POST {GameAction}: a move, resignation, offer, answer, claim or cancel. */
export const GET = api.GET;
export const POST = api.POST;
