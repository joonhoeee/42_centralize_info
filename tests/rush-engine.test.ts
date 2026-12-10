import { DEFAULT_DURATION, DURATIONS, WORDS, applyInput, inputValue, keyAction, letters, newRush, passage, press, stats, tick, timeLeft, type Rush } from "@/lib/rush/engine";

const T0 = 1_000_000;
/** Type a string one key at a time, `gap` ms apart, starting at `at`. "\b" is Backspace. */
function typeOut(r: Rush, text: string, at = T0, gap = 100): Rush {
  [...text].forEach((ch, i) => (r = press(r, ch === "\b" ? "Backspace" : ch, at + i * gap)));
  return r;
}
const game = (words = ["int", "cadet", "peer"], duration = 30) => newRush(words, duration);

test("durations: 15, 30 and 60 seconds, 30 by default", () => {
  expect(DURATIONS).toEqual([15, 30, 60]);
  expect(DEFAULT_DURATION).toBe(30);
});

test("the word list mixes 42 lingo, C keywords and plain English, all lowercase letters", () => {
  for (const w of ["piscine", "cadet", "norminette", "moulinette", "cluster", "peer", "evaluation", "libft", "blackhole"]) expect(WORDS).toContain(w);
  for (const w of ["int", "while", "return", "struct"]) expect(WORDS).toContain(w);
  for (const w of ["the", "and", "you"]) expect(WORDS).toContain(w);
  for (const w of WORDS) expect(w).toMatch(/^[a-z]+$/);
  expect(new Set(WORDS).size).toBe(WORDS.length);
});

test("a passage is the asked number of words from the list, the same for the same seed and different for another", () => {
  const a = passage(7, 50);
  expect(a).toHaveLength(50);
  for (const w of a) expect(WORDS).toContain(w);
  expect(passage(7, 50)).toEqual(a);
  expect(passage(8, 50)).not.toEqual(a);
  // No word twice in a row: it reads like a sentence, not a stutter.
  a.forEach((w, i) => i > 0 && expect(w).not.toBe(a[i - 1]));
});

test("the clock starts on the first keystroke, not before", () => {
  const r = game();
  expect(r.startedAt).toBeNull();
  expect(timeLeft(r, T0 + 99_999)).toBe(30_000);
  const started = press(r, "i", T0);
  expect(started.startedAt).toBe(T0);
  expect(timeLeft(started, T0 + 12_000)).toBe(18_000);
});

test("a space with nothing typed does nothing: it neither starts the clock nor counts", () => {
  const r = press(game(), " ", T0);
  expect(r.startedAt).toBeNull();
  expect(r.keystrokes).toBe(0);
  expect(r.index).toBe(0);
});

test("letters are correct, incorrect (with the key typed instead), extra or still to type; skipped letters of an earlier word are missed", () => {
  const r = typeOut(game(), "inx cad");
  expect(letters(r)).toEqual([
    [{ char: "i", state: "correct" }, { char: "n", state: "correct" }, { char: "t", state: "incorrect", typed: "x" }],
    [{ char: "c", state: "correct" }, { char: "a", state: "correct" }, { char: "d", state: "correct" }, { char: "e", state: "pending" }, { char: "t", state: "pending" }],
    [{ char: "p", state: "pending" }, { char: "e", state: "pending" }, { char: "e", state: "pending" }, { char: "r", state: "pending" }],
  ]);
  const extra = typeOut(game(), "intss");
  expect(letters(extra)[0].slice(3)).toEqual([{ char: "s", state: "extra" }, { char: "s", state: "extra" }]);
  const skipped = typeOut(game(), "ca ");
  expect(letters(skipped)[0]).toEqual([{ char: "i", state: "incorrect", typed: "c" }, { char: "n", state: "incorrect", typed: "a" }, { char: "t", state: "missed" }]);
});

test("backspace mends the current word but never goes back into the one before", () => {
  let r = typeOut(game(), "ix\bnt ");
  expect(r.typed).toEqual(["int", ""]);
  r = typeOut(r, "\b\b", T0 + 1000);
  expect(r.index).toBe(1);
  expect(r.typed).toEqual(["int", ""]);
  // A backspace is not a keystroke: i, x, n, t and the space are.
  expect(r.keystrokes).toBe(5);
  expect(r.correct).toBe(4);
});

test("a space after a correct word is a correct keystroke; after a wrong one it is not", () => {
  expect(typeOut(game(), "int ").correct).toBe(4);
  expect(typeOut(game(), "inr ").correct).toBe(2); // i, n
  expect(typeOut(game(), "in ").correct).toBe(2); // a short word: the space is wrong too
});

test("WPM counts only correct words, each with its space, over the minutes played; raw WPM counts every keystroke", () => {
  // 30 seconds: "int " and "cadet " correct (4 + 6 = 10 chars), "pexr" wrong.
  let r = typeOut(game(["int", "cadet", "peer", "norm"]), "int cadet pexr ");
  r = tick(r, T0 + 30_000);
  const s = stats(r, T0 + 30_000);
  expect(s.chars).toBe(10);
  expect(s.wpm).toBe(4); // 10 / 5 / 0.5
  expect(s.keystrokes).toBe(15);
  expect(s.raw).toBe(6); // 15 / 5 / 0.5
  expect(s.correct).toBe(13); // all but x and the space after it
  expect(s.accuracy).toBe(86); // 13 / 15, rounded down so only a perfect run shows 100%
});

test("a correct start of the word being typed when time runs out counts, without a space", () => {
  let r = typeOut(game(), "int cad");
  r = tick(r, T0 + 30_000);
  expect(stats(r, T0 + 30_000).chars).toBe(7); // "int " + "cad"
  let wrong = typeOut(game(), "int cax");
  wrong = tick(wrong, T0 + 30_000);
  expect(stats(wrong, T0 + 30_000).chars).toBe(4);
});

test("time up: the run ends exactly on time, later keys are ignored, and the result is over the full duration", () => {
  let r = typeOut(game(), "int ");
  r = tick(r, T0 + 29_999);
  expect(r.endedAt).toBeNull();
  r = tick(r, T0 + 31_234);
  expect(r.endedAt).toBe(T0 + 30_000);
  expect(timeLeft(r, T0 + 40_000)).toBe(0);
  const after = press(r, "c", T0 + 31_300);
  expect(after).toBe(r);
  // A key that arrives after the end, before any tick noticed it, ends the run and is not counted.
  const late = press(typeOut(game(), "int "), "c", T0 + 30_500);
  expect(late.endedAt).toBe(T0 + 30_000);
  expect(late.keystrokes).toBe(4);
  expect(stats(late, T0 + 99_000)).toMatchObject({ wpm: 2, ms: 30_000 }); // 4 / 5 / 0.5 = 1.6;
});

test("live WPM while playing is over the time so far", () => {
  const r = typeOut(game(), "int cadet ", T0, 100); // 10 chars, last key at T0 + 900
  expect(stats(r, T0 + 6_000)).toMatchObject({ chars: 10, wpm: 20, ms: 6_000 }); // 10 / 5 / 0.1
});

test("before any keystroke the numbers are all zero, not NaN", () => {
  expect(stats(game(), T0)).toEqual({ wpm: 0, raw: 0, accuracy: 0, chars: 0, keystrokes: 0, correct: 0, ms: 0 });
});

test("only single characters and Backspace are keys; anything else is ignored", () => {
  let r = game();
  for (const k of ["Shift", "Enter", "ArrowLeft", "Tab", "Escape"]) r = press(r, k, T0);
  expect(r).toEqual(game());
});

describe("keyAction: what a key on the page does", () => {
  const key = (k: string, more: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; inField: boolean }> = {}) => ({ key: k, ...more });
  test("letters, the space and Backspace are typed", () => {
    for (const k of ["a", "z", " ", "Backspace", "X"]) expect(keyAction(key(k), true)).toBe("type");
  });
  test("Escape restarts; Tab restarts once a run has begun, and moves focus as usual before", () => {
    expect(keyAction(key("Escape"), false)).toBe("restart");
    expect(keyAction(key("Tab"), true)).toBe("restart");
    expect(keyAction(key("Tab"), false)).toBe("ignore");
  });
  test("shortcuts and keys typed into a form field elsewhere on the page are left alone", () => {
    expect(keyAction(key("c", { ctrlKey: true }), true)).toBe("ignore");
    expect(keyAction(key("r", { metaKey: true }), true)).toBe("ignore");
    expect(keyAction(key("a", { inField: true }), true)).toBe("ignore");
    expect(keyAction(key("Escape", { inField: true }), true)).toBe("ignore");
    expect(keyAction(key("Shift"), true)).toBe("ignore");
  });
});

describe("the hidden text field, for phone keyboards", () => {
  test("it holds the word being typed, so a phone's backspace always has something to delete", () => {
    const r = typeOut(game(), "int ca");
    expect(inputValue(r)).toBe("ca");
    expect(inputValue(game())).toBe("");
  });

  test("a new value in the field is played as the keys that make it: letters typed, the same as from a keyboard", () => {
    const viaField = applyInput(applyInput(applyInput(game(), "i", T0), "in", T0 + 100), "inx", T0 + 200);
    expect(viaField).toEqual(typeOut(game(), "inx"));
  });

  test("a letter removed is a Backspace; a space moves on to the next word and empties the field", () => {
    let r = applyInput(game(), "inx", T0);
    r = applyInput(r, "in", T0 + 100);
    expect(r.typed).toEqual(["in"]);
    expect(r.keystrokes).toBe(3);
    r = applyInput(r, "int ", T0 + 200);
    expect(r.index).toBe(1);
    expect(inputValue(r)).toBe("");
  });

  test("a whole word at once (autocomplete, a suggestion picked, a paste) is each of its keys, the space included", () => {
    const r = applyInput(game(), "int cad", T0);
    expect(r.typed).toEqual(["int", "cad"]);
    expect(r.keystrokes).toBe(7);
    expect(r.correct).toBe(7);
  });

  test("autocorrect swapping letters is the Backspaces and keys that do it, and counts against accuracy", () => {
    let r = applyInput(game(["the"]), "teh", T0);
    r = applyInput(r, "the", T0 + 100);
    expect(r.typed).toEqual(["the"]);
    expect(r.keystrokes).toBe(5); // t e h, then h e after two Backspaces
    expect(r.correct).toBe(3); // t, then h e
  });

  test("nothing new in the field changes nothing, and once the run is over the field takes no more", () => {
    const r = typeOut(game(), "in");
    expect(applyInput(r, "in", T0 + 500)).toBe(r);
    const over = tick(r, T0 + 30_000);
    expect(applyInput(over, "int", T0 + 30_100)).toBe(over);
  });

  test("keys pressed inside the field are typed by the field, not twice; Escape and Tab still restart", () => {
    expect(keyAction({ key: "a", ownInput: true }, true)).toBe("ignore");
    expect(keyAction({ key: "Backspace", ownInput: true }, true)).toBe("ignore");
    expect(keyAction({ key: " ", ownInput: true }, true)).toBe("ignore");
    expect(keyAction({ key: "Escape", ownInput: true }, false)).toBe("restart");
    expect(keyAction({ key: "Tab", ownInput: true }, true)).toBe("restart");
  });
});
