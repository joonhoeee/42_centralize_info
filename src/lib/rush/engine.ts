// Moulinette Rush: a timed typing test. Pure rules, no React: the page keeps a `Rush` and feeds it keys and the time.
//
// Scoring, as typing tests usually do it:
// - A keystroke is any character typed, the space between words included. Backspace is not a keystroke.
// - A keystroke is correct when it matches the passage at that point. A space is correct when the word before it
//   was typed exactly. Extra letters past the end of a word are wrong.
// - WPM: characters of correctly typed words, each with the space after it, plus a correct start of the word being
//   typed when time runs out, divided by 5 and by the minutes played.
// - Raw WPM: every keystroke, divided by 5 and by the minutes played.
// - Accuracy: correct keystrokes over all keystrokes, as a whole percent rounded down (only a perfect run shows 100).

export const DURATIONS = [15, 30, 60] as const;
export type Duration = (typeof DURATIONS)[number];
export const DEFAULT_DURATION: Duration = 30;
export const isDuration = (n: unknown): n is Duration => DURATIONS.includes(n as Duration);
/** Only 30-second runs go on the leaderboard; 15 and 60 are practice, played but never sent. */
export const RANKED_DURATION: Duration = 30;
export const isRanked = (d: number) => d === RANKED_DURATION;

const LINGO = [
  "piscine", "cadet", "pisciner", "norminette", "moulinette", "cluster", "peer", "evaluation", "libft", "blackhole",
  "intra", "bocal", "staff", "exam", "project", "push", "commit", "git", "shell", "minishell", "pipex", "philo",
  "printf", "gnl", "makefile", "segfault", "malloc", "leak", "valgrind", "norm", "corrector", "grade", "outstanding",
  "level", "coalition", "wallet", "points", "logtime", "campus", "imac", "terminal", "vim", "header", "pointer",
];
const C = [
  "int", "char", "void", "if", "else", "while", "for", "return", "struct", "const", "static", "unsigned", "sizeof",
  "break", "continue", "do", "switch", "case", "long", "short", "typedef", "include", "define", "null",
];
const ENGLISH = [
  "the", "and", "you", "that", "was", "with", "they", "this", "have", "from", "one", "had", "word", "but", "not",
  "what", "all", "were", "when", "your", "can", "said", "there", "use", "each", "which", "she", "how", "their",
  "will", "other", "about", "out", "many", "then", "them", "these", "some", "her", "would", "make", "like", "him",
  "into", "time", "has", "look", "two", "more", "write", "see", "number", "way", "could", "people", "than", "first",
  "water", "been", "call", "who", "its", "now", "find", "day", "did", "get", "come", "made", "may", "part", "over",
  "new", "sound", "take", "only", "little", "work", "know", "place", "year", "live", "back", "give", "most", "very",
  "after", "thing", "our", "just", "name", "good", "man", "think", "say", "great", "where", "help", "through", "much",
  "before", "line", "right", "too", "mean", "old", "any", "same", "tell", "boy", "follow", "came", "want", "show",
  "also", "around", "form", "three", "small", "set", "put", "end", "does", "another", "well", "large", "must", "big",
  "even", "such", "because", "turn", "here", "why", "ask", "went", "men", "read", "need", "land", "different", "home",
  "move", "try", "kind", "hand", "picture", "again", "change", "off", "play", "spell", "air", "away", "animal",
  "house", "point", "page", "letter", "mother", "answer", "found", "study", "still", "learn", "should", "world",
  "fast", "late", "night", "friend", "coffee", "code", "test", "run", "fix", "bug", "team", "start", "stop", "done",
];

/** Every word a passage can hold. */
export const WORDS: readonly string[] = [...LINGO, ...C, ...ENGLISH];

// Mostly plain English, so it reads like a typing test and not a glossary.
const MIX: [readonly string[], number][] = [[ENGLISH, 0.6], [LINGO, 0.25], [C, 0.15]];

// A small repeatable random number generator (mulberry32), as in Black Hole Run, so a seed always gives the same passage.
function random(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) | 0;
  let r = Math.imul(next ^ (next >>> 15), next | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return [((r ^ (r >>> 14)) >>> 0) / 4294967296, next];
}

/** `count` words for one run, never the same word twice in a row. */
export function passage(seed: number, count: number): string[] {
  const out: string[] = [];
  let s = seed | 0;
  let r: number;
  while (out.length < count) {
    [r, s] = random(s);
    let list = MIX[MIX.length - 1][0];
    for (const [words, share] of MIX) {
      if (r < share) {
        list = words;
        break;
      }
      r -= share;
    }
    [r, s] = random(s);
    const word = list[Math.floor(r * list.length)];
    if (word !== out[out.length - 1]) out.push(word);
  }
  return out;
}

/** Enough words that nobody can reach the end: 300 words a minute. */
export const passageLength = (duration: Duration) => duration * 5;

export type Rush = {
  words: string[];
  /** What has been typed for each word so far; the last one is the word being typed. */
  typed: string[];
  /** The word being typed. */
  index: number;
  duration: number;
  startedAt: number | null;
  endedAt: number | null;
  keystrokes: number;
  correct: number;
};

export function newRush(words: string[], duration: number): Rush {
  return { words, typed: [""], index: 0, duration, startedAt: null, endedAt: null, keystrokes: 0, correct: 0 };
}

const endOf = (r: Rush) => (r.startedAt === null ? null : r.startedAt + r.duration * 1000);

/** Ends the run once its time is up. Call it on a timer; keys call it too. */
export function tick(r: Rush, now: number): Rush {
  const end = endOf(r);
  if (end === null || r.endedAt !== null || now < end) return r;
  return { ...r, endedAt: end };
}

/** Milliseconds left: the full duration before the first key, none once ended. */
export function timeLeft(r: Rush, now: number): number {
  const end = endOf(r);
  if (end === null) return r.duration * 1000;
  if (r.endedAt !== null) return 0;
  return Math.max(0, end - now);
}

/**
 * One key: a single character, or "Backspace". Anything else (Shift, Tab, arrows...) is ignored.
 * The first character starts the clock. Backspace only mends the word being typed.
 */
export function press(r: Rush, key: string, now: number): Rush {
  if (r.endedAt !== null) return r;
  const timed = tick(r, now);
  if (timed !== r) return timed;
  const word = r.words[r.index];
  const current = r.typed[r.index];
  if (key === "Backspace") {
    if (!current) return r;
    const typed = [...r.typed];
    typed[r.index] = current.slice(0, -1);
    return { ...r, typed };
  }
  if ([...key].length !== 1 || word === undefined) return r;
  if (key === " ") {
    if (!current) return r;
    const typed = [...r.typed, ""];
    const next = { ...r, typed, index: r.index + 1, keystrokes: r.keystrokes + 1, correct: r.correct + (current === word ? 1 : 0) };
    return next.index >= r.words.length ? { ...next, endedAt: now } : next;
  }
  const typed = [...r.typed];
  typed[r.index] = current + key;
  const right = word[current.length] === key;
  return { ...r, typed, startedAt: r.startedAt ?? now, keystrokes: r.keystrokes + 1, correct: r.correct + (right ? 1 : 0) };
}

export type LetterState = "correct" | "incorrect" | "extra" | "pending" | "missed";
/** `char` is the passage's letter (or the extra one typed); `typed` is the wrong key pressed in its place, on incorrect letters only. */
export type Letter = { char: string; state: LetterState; typed?: string };

/** Every letter of the passage with how it was typed, word by word. Extra letters typed past a word's end come after it. */
export function letters(r: Rush): Letter[][] {
  return r.words.map((word, i) => {
    const typed = r.typed[i] ?? "";
    const done = i < r.index;
    const out: Letter[] = [...word].map((char, j): Letter => {
      if (j >= typed.length) return { char, state: done ? "missed" : "pending" };
      return typed[j] === char ? { char, state: "correct" } : { char, state: "incorrect", typed: typed[j] };
    });
    for (const char of typed.slice(word.length)) out.push({ char, state: "extra" });
    return out;
  });
}

/** Characters that count for WPM: correct words with their spaces, and a correct start of the word being typed. */
function countedChars(r: Rush): number {
  let n = 0;
  for (let i = 0; i < r.index; i++) if (r.typed[i] === r.words[i]) n += r.words[i].length + 1;
  const current = r.typed[r.index] ?? "";
  if (current && r.words[r.index]?.startsWith(current)) n += current.length;
  return n;
}

/** Words a minute: characters over five, over the minutes. Shared with the server, which works it out again itself. */
export const wpmOf = (chars: number, ms: number) => (ms > 0 ? Math.round((chars / 5) * (60_000 / ms)) : 0);
/** Accuracy as a whole percent, rounded down. */
export const accuracyOf = (correct: number, keystrokes: number) => (keystrokes > 0 ? Math.floor((correct / keystrokes) * 100) : 0);

export type RushStats = { wpm: number; raw: number; accuracy: number; chars: number; keystrokes: number; correct: number; ms: number };

/** The numbers now: live while playing, final once ended (then over the full time played). */
export function stats(r: Rush, now: number): RushStats {
  const ms = r.startedAt === null ? 0 : (r.endedAt ?? Math.min(now, endOf(r)!)) - r.startedAt;
  const chars = countedChars(r);
  return {
    wpm: wpmOf(chars, ms),
    raw: wpmOf(r.keystrokes, ms),
    accuracy: accuracyOf(r.correct, r.keystrokes),
    chars,
    keystrokes: r.keystrokes,
    correct: r.correct,
    ms,
  };
}

export type KeyAction = "type" | "restart" | "ignore";
/**
 * What a key pressed on the page does. `inField` is true when it was typed into a form field elsewhere on the page
 * (the header's search box), which is left alone. Tab restarts only once a run has begun, so before that it still
 * moves focus around the page for people using the keyboard.
 */
export function keyAction(
  e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; inField?: boolean; ownInput?: boolean },
  begun: boolean,
): KeyAction {
  if (e.inField || e.ctrlKey || e.metaKey || e.altKey) return "ignore";
  if (e.key === "Escape") return "restart";
  if (e.key === "Tab") return begun ? "restart" : "ignore";
  if (e.ownInput) return "ignore"; // the game's own hidden field types its keys through its value (see applyInput), not twice
  return e.key === "Backspace" || [...e.key].length === 1 ? "type" : "ignore";
}

// The hidden text field, for phone keyboards. They rarely send usable keydown events (often just "Unidentified"),
// and compose, autocorrect and suggest whole words. So the field holds the word being typed, and each new value is
// played as the keys that turn the old value into the new one: Backspaces back to where they differ, then the
// rest typed one by one. Holding the word (not staying empty) gives the keyboard's backspace something to delete.

/** What the hidden field should hold: the word being typed so far. */
export const inputValue = (r: Rush) => r.typed[r.index] ?? "";

/** Play a new value of the hidden field. The same value again changes nothing. */
export function applyInput(r: Rush, value: string, now: number): Rush {
  const before = [...inputValue(r)];
  const after = [...value];
  let same = 0;
  while (same < before.length && same < after.length && before[same] === after[same]) same++;
  const keys = [...Array<string>(before.length - same).fill("Backspace"), ...after.slice(same)];
  return keys.reduce((s, key) => press(s, key, now), r);
}
