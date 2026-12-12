// What every chess route shares: the session and store check, error handling, and bringing a game up to date.
import { errorResponse } from "@/lib/api";
import { requireSession } from "@/lib/session";
import { CHESS_RULES, settle, type GameRecord, type GameRules } from "./game";
import { commit, type ChessStore } from "./store";
import { CHESS, type Variant } from "./variant";

export const refused = (message: string, status = 400) => Response.json({ error: { kind: "refused", message } }, { status });
const unavailable = (label: string) => Response.json({ error: { kind: "upstream", message: `${label} is unavailable right now.` } }, { status: 503 });

/** Signed in and a database configured, with any database trouble turned into chess's own message. */
export async function chessRoute(
  handler: (login: string, store: ChessStore, now: number) => Promise<Response>,
  variant: Variant = CHESS,
): Promise<Response> {
  const session = await requireSession();
  if (!session) return errorResponse("session");
  const store = variant.store();
  if (!store) return unavailable(variant.label);
  try {
    return await handler(session.login, store, Date.now());
  } catch (err) {
    console.error(`${variant.name}:`, err instanceof Error ? err.message : err);
    return unavailable(variant.label);
  }
}

/**
 * Stores `after` and returns the game as now stored (with any rating change), or null when another
 * request changed the game first.
 */
export async function write(store: ChessStore, before: GameRecord, after: GameRecord): Promise<GameRecord | null> {
  if (after === before) return before;
  if (!(await commit(store, before, after))) return null;
  return store.get(before.id);
}

/** The game with what time alone has done to it applied and stored. On a lost race, whatever is stored now. */
export async function settled(store: ChessStore, g: GameRecord, now: number, rules: GameRules = CHESS_RULES): Promise<GameRecord> {
  const after = settle(g, now, rules);
  if (after === g) return g;
  return (await write(store, g, after)) ?? (await store.get(g.id)) ?? after;
}

/** The game this login is still in, after settling it; null when there is none. */
export async function activeGame(store: ChessStore, login: string, now: number, rules: GameRules = CHESS_RULES): Promise<GameRecord | null> {
  const g = await store.active(login);
  if (!g) return null;
  const s = await settled(store, g, now, rules);
  return s.status === "waiting" || s.status === "playing" ? s : null;
}

export const ALREADY_OPEN = "You already have a game or lobby open. Finish or cancel it first.";
