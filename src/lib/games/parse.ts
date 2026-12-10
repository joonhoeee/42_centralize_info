// Reads the "share" text each game copies when you finish, and nothing else.
// The shapes were read from the games' own code in December 2026; if a game changes its text, change it here.

export type Game = "wordle" | "krillion" | "contexto" | "connections" | "poopdle";
export const GAMES: { id: Game; label: string }[] = [
  { id: "wordle", label: "Wordle" },
  { id: "krillion", label: "Krillion" },
  { id: "contexto", label: "Contexto" },
  { id: "connections", label: "Connections" },
  { id: "poopdle", label: "Poopdle" },
];
export function isGame(value: unknown): value is Game {
  return GAMES.some((g) => g.id === value);
}

/**
 * One result. `value` is guesses for Wordle and Contexto, points for Krillion, mistakes for Connections
 * and steps for Poopdle; `hints` is hints for Contexto and Poopdle and, for Connections, the groups found.
 * A failed Wordle is 6 guesses unsolved; a Contexto that was given up is unsolved; a Connections with
 * four mistakes is unsolved.
 */
export type Score = { game: Game; puzzle: number; solved: boolean; value: number; hints: number; hard: boolean };
export type ScoreRow = Score & { login: string; postedAt: number };

export const MAX_TEXT = 500;
const NOT_A_SHARE = "That doesn't look like a share text from Wordle, Krillion, Contexto, Connections or Poopdle. Use the game's Share button and paste what it copies.";

const digits = (s: string) => Number(s.replace(/\D/g, ""));

export function parseShare(raw: string): { ok: true; score: Score } | { ok: false; message: string } {
  const text = raw.trim();
  const no = (message: string) => ({ ok: false as const, message });
  if (!text) return no("Paste the share text from the game first.");
  if (text.length > MAX_TEXT) return no("That text is too long to be a share text.");

  // Wordle 1,234 3/6   (X/6 = failed, * = hard mode)
  const wordle = /^Wordle\s+(\d[\d,.   ]*?)\s+(\d|X)\/6(\*)?/m.exec(text);
  if (wordle) {
    const solved = wordle[2] !== "X";
    const guesses = solved ? Number(wordle[2]) : 6;
    const puzzle = digits(wordle[1]);
    if (guesses < 1 || guesses > 6 || puzzle < 1) return no("That Wordle score isn't possible.");
    return { ok: true, score: { game: "wordle", puzzle, solved, value: guesses, hints: 0, hard: Boolean(wordle[3]) } };
  }

  // Krillion #57 🦐 8421  <tiers>, with the points on the same line or the next      (⟲ archive, ∞ unlimited and Shuffle are other modes)
  if (/^Krillion\b/m.test(text)) {
    const krillion = /^Krillion #(\d+)\s*🦐\s*(\d[\d,]*)/m.exec(text);
    if (!krillion) return no("Only Krillion's daily dive counts here, not archive, unlimited or shuffle games.");
    const puzzle = Number(krillion[1]);
    if (puzzle < 1) return no("That Krillion result isn't possible.");
    return { ok: true, score: { game: "krillion", puzzle, solved: true, value: digits(krillion[2]), hints: 0, hard: false } };
  }

  // I played contexto.me 12/09/2026 and got it in 45 guesses [and 2 hints].   /   ... but I gave up in 60 guesses and 3 hints.
  // Older versions wrote "#812" where the date is now; both are read. "unlimited" games do not count.
  const contexto = /I played contexto\.me (#\d+|\d{1,2}\/\d{1,2}\/\d{4}|\S+) (and got it|but I gave up) in (\d+) guess(?:es)?(?: and (\d+) hints?)?/.exec(text);
  if (contexto) {
    const puzzle = contextoPuzzle(contexto[1]);
    if (puzzle === null) return no("Only Contexto's daily game counts here, not unlimited games.");
    const guesses = Number(contexto[3]);
    if (guesses < 1 || puzzle < 1) return no("That Contexto result isn't possible.");
    return {
      ok: true,
      score: { game: "contexto", puzzle, solved: contexto[2] === "and got it", value: guesses, hints: Number(contexto[4] ?? 0), hard: false },
    };
  }

  // Connections\nPuzzle #567\n🟨🟨🟨🟨\n🟩🟩🟦🟩\n...   one row of four squares per guess; a row of one colour is a group found.
  const connections = /^Connections\s*\n\s*Puzzle #\s*(\d[\d,]*)/m.exec(text);
  if (connections) {
    const puzzle = digits(connections[1]);
    const rows = text
      .slice(connections.index + connections[0].length)
      .split(/\r?\n/)
      .map((line) => Array.from(line.trim()))
      .filter((cells) => cells.length === 4 && cells.every((c) => CONNECTIONS_SQUARES.includes(c)));
    const groups = rows.filter((cells) => cells.every((c) => c === cells[0])).length;
    const mistakes = rows.length - groups;
    if (puzzle < 1 || !rows.length || groups > 4 || mistakes > 4 || (groups < 4 && mistakes < 4)) return no("That Connections result isn't possible.");
    return { ok: true, score: { game: "connections", puzzle, solved: groups === 4, value: mistakes, hints: groups, hard: false } };
  }

  // Poopdle #42 · SOLID · 🔥 3 · 💡×1\nSOOT → POOP · 5 steps (+1) · SOLID\n...     ("Poopdle Unlimited" is the practice mode)
  if (/^Poopdle\b/m.test(text)) {
    const head = /^Poopdle #(\d+)([^\n]*)/m.exec(text);
    if (!head) return no("Only Poopdle's daily puzzle counts here, not unlimited games.");
    const steps = /POOP\s*·\s*(\d+) steps?/.exec(text) ?? /POOP in (\d+) steps?/.exec(text);
    if (!steps) return no("That Poopdle share text has no step count. Use the game's Share button and paste what it copies.");
    const puzzle = Number(head[1]);
    const value = Number(steps[1]);
    if (puzzle < 1 || value < 1) return no("That Poopdle result isn't possible.");
    const hints = Number(/💡\s*[×x]\s*(\d+)/.exec(head[2])?.[1] ?? 0);
    return { ok: true, score: { game: "poopdle", puzzle, solved: true, value, hints, hard: false } };
  }

  return no(NOT_A_SHARE);
}

const CONNECTIONS_SQUARES = ["🟨", "🟩", "🟦", "🟪"];

const DAY_MS = 86_400_000;
const CONTEXTO_EN_START = Date.UTC(2022, 8, 18); // English game #0 is 2022-09-18; the share date is start + puzzle days

/** "#812" or the English share date "MM/DD/YYYY" to a puzzle number; null for anything else (an unlimited game, a bad date). */
function contextoPuzzle(label: string): number | null {
  if (label.startsWith("#")) return Number(label.slice(1));
  const date = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(label);
  if (!date) return null;
  const [month, day, year] = [Number(date[1]), Number(date[2]), Number(date[3])];
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  if (back.getUTCMonth() !== month - 1 || back.getUTCDate() !== day) return null;
  return Math.round((ms - CONTEXTO_EN_START) / DAY_MS);
}
