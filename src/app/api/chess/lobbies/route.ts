import { liveApi } from "@/lib/chess/api";
import { CHESS } from "@/lib/chess/variant";

export type { LobbyItem, LobbyList } from "@/lib/chess/api";
export const dynamic = "force-dynamic";

const api = liveApi(CHESS).lobbies;
/** GET: open public lobbies and the one you're in. POST {settings}: open a lobby. */
export const GET = api.GET;
export const POST = api.POST;
