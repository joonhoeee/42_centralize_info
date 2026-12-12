// Xiangqi's rules in the shape the shared live-game logic (lib/chess/game.ts) wants.
import type { GameRules } from "../chess/game";
import { Game, UCI, cannotAttack } from "./rules";

export const XIANGQI_RULES: GameRules = {
  play(moves, uci) {
    if (!UCI.test(uci)) return { ok: false, message: "That move isn't possible." };
    let game: Game;
    try {
      game = new Game(undefined, moves);
      game.play(uci);
    } catch {
      return { ok: false, message: "That move isn't possible." };
    }
    return { ok: true, end: game.end() };
  },
  cannotWin(moves, side) {
    return cannotAttack(new Game(undefined, moves).position, side);
  },
  result(moves) {
    return new Game(undefined, moves).end();
  },
  uci: UCI,
};
