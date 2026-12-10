import { parseShare } from "@/lib/games/parse";

const ok = (text: string) => {
  const r = parseShare(text);
  if (!r.ok) throw new Error("refused: " + r.message);
  return r.score;
};
const refused = (text: string) => {
  const r = parseShare(text);
  expect(r.ok).toBe(false);
  return r.ok ? "" : r.message;
};

test("Wordle: number, guesses, with its grid", () => {
  expect(ok("Wordle 1,234 3/6\n\n⬛🟨⬛⬛⬛\n🟩🟩⬛🟩⬛\n🟩🟩🟩🟩🟩")).toEqual({ game: "wordle", puzzle: 1234, solved: true, value: 3, hints: 0, hard: false });
});
test("Wordle: a fail is X/6 and counts as 6 guesses unsolved; * is hard mode", () => {
  expect(ok("Wordle 987 X/6*")).toEqual({ game: "wordle", puzzle: 987, solved: false, value: 6, hints: 0, hard: true });
  expect(ok("  Wordle 1.234 1/6")).toMatchObject({ puzzle: 1234, value: 1 });
});
test("Krillion: day and points, with tiers and the optional link after", () => {
  expect(ok("Krillion #57 🦐 8421  🟦🟦🟪  https://krillion.io")).toEqual({ game: "krillion", puzzle: 57, solved: true, value: 8421, hints: 0, hard: false });
});
test("Krillion: what the Share button really copies puts the points on their own line", () => {
  expect(ok("Krillion #145 🦐\n355\n\n🐟🦑🐟🐟🦑🦑🏮")).toEqual({ game: "krillion", puzzle: 145, solved: true, value: 355, hints: 0, hard: false });
  expect(ok("Krillion #145 🦐\r\n1,355\r\n\r\n🐟")).toMatchObject({ value: 1355 });
  refused("Krillion #145 🦐\n\n🐟🦑");
});
test("Krillion: archive, unlimited and shuffle games are not the daily one", () => {
  for (const t of ["Krillion ⟲ #12 🦐 900  🟦", "Krillion ∞ #3 🦐 900  🟦", "Krillion Shuffle ∞ 🦐 900  🟦"]) expect(refused(t)).toMatch(/daily/i);
});
test("Contexto: solved, with and without hints", () => {
  expect(ok("I played contexto.me #812 and got it in 45 guesses.\n\n🟩🟩 10\n🟨 5\n🟥 30")).toEqual({ game: "contexto", puzzle: 812, solved: true, value: 45, hints: 0, hard: false });
  expect(ok("I played contexto.me #812 and got it in 1 guess and 1 hint.")).toMatchObject({ value: 1, hints: 1 });
  expect(ok("I played contexto.me #812 and got it in 30 guesses and 2 hints.")).toMatchObject({ value: 30, hints: 2 });
});
test("Contexto: the dated share text maps the date to the puzzle number", () => {
  expect(ok("I played contexto.me 12/09/2026 and got it in 56 guesses.\n\n🟩 16\n🟨 16\n🟥🟥 24")).toEqual({ game: "contexto", puzzle: 1543, solved: true, value: 56, hints: 0, hard: false });
  expect(ok("I played contexto.me 09/19/2022 and got it in 3 guesses and 1 hint.")).toMatchObject({ puzzle: 1, hints: 1 });
  expect(refused("I played contexto.me unlimited and got it in 5 guesses.")).toMatch(/daily/i);
  refused("I played contexto.me 13/40/2026 and got it in 5 guesses.");
});
test("Contexto: giving up is kept as unsolved", () => {
  expect(ok("I played contexto.me #812 but I gave up in 60 guesses and 3 hints.")).toEqual({ game: "contexto", puzzle: 812, solved: false, value: 60, hints: 3, hard: false });
});
test("refused: empty, prose, impossible scores, and anything over 500 characters", () => {
  expect(refused("")).toMatch(/paste/i);
  expect(refused("I got it in 2 today!")).toMatch(/share text/i);
  refused("Wordle 1,234 9/6");
  refused("Wordle 1,234 0/6");
  refused("I played contexto.me #812 and got it in 0 guesses.");
  expect(refused("Wordle 1,234 3/6" + "⬛".repeat(600))).toMatch(/long/i);
});

test("Connections: a clean solve, mistakes counted from mixed rows", () => {
  expect(ok("Connections\nPuzzle #567\n🟨🟨🟨🟨\n🟩🟩🟩🟩\n🟦🟦🟦🟦\n🟪🟪🟪🟪")).toEqual({ game: "connections", puzzle: 567, solved: true, value: 0, hints: 4, hard: false });
  expect(ok("Connections\r\nPuzzle #1,278\r\n🟨🟨🟩🟨\r\n🟨🟨🟨🟨\r\n🟦🟪🟦🟦\r\n🟩🟩🟩🟩\r\n🟦🟦🟦🟦\r\n🟪🟪🟪🟪")).toMatchObject({ puzzle: 1278, solved: true, value: 2 });
});
test("Connections: four mistakes is a fail, with the groups found kept", () => {
  expect(ok("Connections\nPuzzle #567\n🟨🟨🟨🟨\n🟩🟦🟩🟩\n🟦🟩🟦🟦\n🟪🟦🟪🟪\n🟩🟪🟩🟩")).toEqual({ game: "connections", puzzle: 567, solved: false, value: 4, hints: 1, hard: false });
  expect(refused("Connections\nPuzzle #567\n🟨🟨🟨🟨\n🟩🟦🟩🟩")).toMatch(/possible/);
});
test("Poopdle: the daily share text gives steps and hints", () => {
  const share = "Poopdle #42 · Hard · 🔥 3 · 💡×2\nSOOT → POOP · 5 steps (+1) · SOLID\n💩 POOP in 5 steps (+1) · SOLID\n\n🟩🟩🟩🟩🟨\nSOLID · +1 extra · par 4\n\nhttps://www.poopdle.games/#game";
  expect(ok(share)).toEqual({ game: "poopdle", puzzle: 42, solved: true, value: 5, hints: 2, hard: false });
  expect(ok("Poopdle #7 · Easy\nPOOL → POOP · 1 steps · PERFECT")).toMatchObject({ puzzle: 7, value: 1, hints: 0 });
  expect(refused("Poopdle Unlimited · 💡×1\nSOOT → POOP · 5 steps (+1) · SOLID")).toMatch(/daily/i);
});
