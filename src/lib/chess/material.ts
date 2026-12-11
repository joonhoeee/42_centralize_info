// What each side has taken, read from the position alone, and who is ahead on points.
import type { Side } from "./settings";

export const PIECE_VALUE: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
const START: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
const ORDER = ["q", "r", "b", "n", "p"] as const;

export type Material = {
  /** The opponent's pieces each side has captured, most valuable first, as piece letters. */
  captured: Record<Side, string[]>;
  /** Points ahead (0 for the side that is level or behind). */
  advantage: Record<Side, number>;
};

/**
 * Captured pieces for both sides from a FEN. A promoted piece counts against that side's missing pawns, so
 * promoting a pawn doesn't show it as captured.
 */
export function materialOf(fen: string): Material {
  const count: Record<Side, Record<string, number>> = { w: { q: 0, r: 0, b: 0, n: 0, p: 0 }, b: { q: 0, r: 0, b: 0, n: 0, p: 0 } };
  for (const ch of fen.split(" ")[0]) {
    const t = ch.toLowerCase();
    if (!(t in START)) continue;
    count[ch === t ? "b" : "w"][t]++;
  }
  const lost = (side: Side): string[] => {
    const c = count[side];
    const promoted = ORDER.filter((t) => t !== "p").reduce((n, t) => n + Math.max(0, c[t] - START[t]), 0);
    const out: string[] = [];
    for (const t of ORDER) {
      const missing = t === "p" ? Math.max(0, START.p - c.p - promoted) : Math.max(0, START[t] - c[t]);
      for (let i = 0; i < missing; i++) out.push(t);
    }
    return out;
  };
  const points = (side: Side) => ORDER.reduce((n, t) => n + count[side][t] * PIECE_VALUE[t], 0);
  const diff = points("w") - points("b");
  return {
    captured: { w: lost("b"), b: lost("w") },
    advantage: { w: Math.max(0, diff), b: Math.max(0, -diff) },
  };
}
