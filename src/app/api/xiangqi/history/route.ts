import { liveApi } from "@/lib/chess/api";
import { XIANGQI } from "@/lib/chess/variant";

export type { HistoryList } from "@/lib/chess/api";
export const dynamic = "force-dynamic";

const api = liveApi(XIANGQI).history;
/** GET: your finished games, newest first. POST: keep a finished game against the computer. */
export const GET = api.GET;
export const POST = api.POST;
