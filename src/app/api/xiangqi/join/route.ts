import { liveApi } from "@/lib/chess/api";
import { XIANGQI } from "@/lib/chess/variant";

export const dynamic = "force-dynamic";

/** POST {id} or {code}: take the empty seat in a lobby, which starts the game. */
export const POST = liveApi(XIANGQI).join.POST;
