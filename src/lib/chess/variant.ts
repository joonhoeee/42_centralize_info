// Chess and Chinese chess share the live-game server: lobbies, clocks, ratings, history. A variant says which
// tables to use and which rules check the moves.
import { XIANGQI_RULES } from "../xiangqi/game-rules";
import { CHESS_RULES, type GameRules } from "./game";
import { chessStore, xiangqiStore, type ChessStore } from "./store";

export type Variant = { name: "chess" | "xiangqi"; label: string; store(): ChessStore | null; rules: GameRules };

export const CHESS: Variant = { name: "chess", label: "Chess", store: () => chessStore(), rules: CHESS_RULES };
export const XIANGQI: Variant = { name: "xiangqi", label: "Chinese chess", store: () => xiangqiStore(), rules: XIANGQI_RULES };
