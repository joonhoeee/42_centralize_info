// An in-memory ChessStore with the same rules as the Neon one: versions must match, copies never shared.
import type { GameRecord } from "@/lib/chess/game";
import type { ComputerGameRecord } from "@/lib/chess/history";
import type { PuzzlePlayer } from "@/lib/chess/puzzles";
import { START_RATING, type RatingRow } from "@/lib/chess/rating";
import type { ChessStore } from "@/lib/chess/store";

export function memoryChessStore(): ChessStore & { games: Map<string, GameRecord>; rows: Map<string, RatingRow>; computer: Map<string, ComputerGameRecord>; puzzlers: Map<string, PuzzlePlayer> } {
  const games = new Map<string, GameRecord>();
  const computer = new Map<string, ComputerGameRecord>();
  const puzzlers = new Map<string, PuzzlePlayer>();
  const rows = new Map<string, RatingRow>();
  const copy = <T>(x: T): T => structuredClone(x);
  const live = (g: GameRecord) => g.status === "waiting" || g.status === "playing";
  const write = (g: GameRecord) => {
    const stored = games.get(g.id);
    if (!stored || stored.version !== g.version) return false;
    games.set(g.id, { ...copy(g), version: g.version + 1 });
    return true;
  };
  return {
    games,
    rows,
    computer,
    puzzlers,
    async puzzlePlayer(login) {
      const p = puzzlers.get(login);
      return p ? copy(p) : null;
    },
    async savePuzzlePlayer(p) {
      puzzlers.set(p.login, copy(p));
    },
    async finished(login, limit) {
      return [...games.values()]
        .filter((x) => x.status === "over" && [x.creator, x.white, x.black].includes(login))
        .sort((a, b) => (b.result?.at ?? 0) - (a.result?.at ?? 0))
        .slice(0, limit)
        .map(copy);
    },
    async saveComputerGame(r) {
      if (!computer.has(r.id)) computer.set(r.id, copy(r));
    },
    async computerGames(login, limit) {
      return [...computer.values()]
        .filter((r) => r.login === login)
        .sort((a, b) => b.endedAt - a.endedAt)
        .slice(0, limit)
        .map(copy);
    },
    async get(id) {
      const g = games.get(id);
      return g ? copy(g) : null;
    },
    async byCode(code) {
      const g = [...games.values()].find((x) => x.code === code);
      return g ? copy(g) : null;
    },
    async active(login) {
      const g = [...games.values()].find((x) => live(x) && [x.creator, x.white, x.black].includes(login));
      return g ? copy(g) : null;
    },
    async open() {
      return [...games.values()].filter((x) => x.status === "waiting" && x.settings.visibility === "public").map(copy);
    },
    async unfinished() {
      return [...games.values()].filter(live).map(copy);
    },
    async create(g) {
      if (games.has(g.id) || (g.code && [...games.values()].some((x) => x.code === g.code))) throw new Error("duplicate");
      games.set(g.id, { ...copy(g), version: 0 });
    },
    async save(g) {
      return write(g);
    },
    async finishRated(g, change, scoreW) {
      if (!write(g)) return false;
      const apply = (login: string, delta: number, score: number) => {
        const r = rows.get(login) ?? { login, rating: START_RATING, games: 0, wins: 0, draws: 0, losses: 0 };
        rows.set(login, {
          login,
          rating: r.rating + delta,
          games: r.games + 1,
          wins: r.wins + (score === 1 ? 1 : 0),
          draws: r.draws + (score === 0.5 ? 1 : 0),
          losses: r.losses + (score === 0 ? 1 : 0),
        });
      };
      apply(g.white!, change.w, scoreW);
      apply(g.black!, change.b, 1 - scoreW);
      return true;
    },
    async ratings(logins) {
      return [...rows.values()].filter((r) => !logins || logins.includes(r.login)).map(copy);
    },
  };
}
