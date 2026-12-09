// The settings a lobby is created with. Only these values exist; anything else from a request is refused.

export type Side = "w" | "b";
export type TimeControl = "1+0" | "3+2" | "5+3" | "10+0" | "15+10" | "none";

/** "M+S": M minutes for each player for the whole game, plus S seconds added after each of their moves. */
export const TIME_CONTROLS: { id: TimeControl; label: string; baseMs: number; incMs: number }[] = [
  { id: "1+0", label: "1+0", baseMs: 60_000, incMs: 0 },
  { id: "3+2", label: "3+2", baseMs: 180_000, incMs: 2_000 },
  { id: "5+3", label: "5+3", baseMs: 300_000, incMs: 3_000 },
  { id: "10+0", label: "10+0", baseMs: 600_000, incMs: 0 },
  { id: "15+10", label: "15+10", baseMs: 900_000, incMs: 10_000 },
  { id: "none", label: "No clock", baseMs: 0, incMs: 0 },
];

export type LobbySettings = { side: Side | "random"; time: TimeControl; visibility: "public" | "private"; rated: boolean; takebacks: boolean };

export const DEFAULT_SETTINGS: LobbySettings = { side: "random", time: "5+3", visibility: "public", rated: true, takebacks: false };

export function timeControl(id: TimeControl) {
  return TIME_CONTROLS.find((t) => t.id === id)!;
}

/** Settings from a request body. Missing fields take the defaults; a wrong type or unknown value refuses the lot. */
export function parseSettings(body: unknown): LobbySettings | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const s = { ...DEFAULT_SETTINGS };
  if (b.side !== undefined) {
    if (b.side !== "w" && b.side !== "b" && b.side !== "random") return null;
    s.side = b.side;
  }
  if (b.time !== undefined) {
    if (!TIME_CONTROLS.some((t) => t.id === b.time)) return null;
    s.time = b.time as TimeControl;
  }
  if (b.visibility !== undefined) {
    if (b.visibility !== "public" && b.visibility !== "private") return null;
    s.visibility = b.visibility;
  }
  if (b.rated !== undefined) {
    if (typeof b.rated !== "boolean") return null;
    s.rated = b.rated;
  }
  if (b.takebacks !== undefined) {
    if (typeof b.takebacks !== "boolean") return null;
    s.takebacks = b.takebacks;
  }
  return s;
}
