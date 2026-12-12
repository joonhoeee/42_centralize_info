// What a player has finished in Learn and Train, kept in this browser.
const KEY = "chess:progress";

export type Progress = {
  lessons: Record<string, true>;
  drills: Record<string, true>;
  openings: Record<string, true>;
  /** Best coordinates score per side played. */
  coords: { w: number; b: number };
};

const EMPTY: Progress = { lessons: {}, drills: {}, openings: {}, coords: { w: 0, b: 0 } };

export function loadProgress(): Progress {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return raw && typeof raw === "object" ? { ...EMPTY, ...raw, coords: { ...EMPTY.coords, ...raw.coords } } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function saveProgress(change: (p: Progress) => Progress): Progress {
  const next = change(loadProgress());
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // private window or storage blocked: progress just isn't kept
  }
  return next;
}
