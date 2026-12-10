import { klDay, rank, scoreLabel, todaysPuzzle } from "@/lib/games/rank";
import type { Game, ScoreRow } from "@/lib/games/parse";

const row = (game: Game, login: string, value: number, extra: Partial<ScoreRow> = {}): ScoreRow => ({
  game, puzzle: 1, login, value, solved: true, hints: 0, hard: false, postedAt: 0, ...extra,
});
const order = (rows: (ScoreRow & { rank: number })[]) => rows.map((r) => `${r.rank}:${r.login}`);

test("Wordle: fewer guesses first, a fail last, equal scores share a rank in posting order", () => {
  const rows = [
    row("wordle", "fail", 6, { solved: false, postedAt: 1 }),
    row("wordle", "four", 4, { postedAt: 2 }),
    row("wordle", "late3", 3, { postedAt: 9 }),
    row("wordle", "early3", 3, { postedAt: 3 }),
    row("wordle", "six", 6, { postedAt: 4 }),
  ];
  expect(order(rank("wordle", rows))).toEqual(["1:early3", "1:late3", "3:four", "4:six", "5:fail"]);
});
test("Contexto: fewer guesses, then fewer hints, gave up last", () => {
  const rows = [
    row("contexto", "gaveup", 5, { solved: false }),
    row("contexto", "hinted", 20, { hints: 2 }),
    row("contexto", "clean", 20),
    row("contexto", "slow", 90),
  ];
  expect(order(rank("contexto", rows))).toEqual(["1:clean", "2:hinted", "3:slow", "4:gaveup"]);
});
test("Krillion: more points first", () => {
  expect(order(rank("krillion", [row("krillion", "a", 100), row("krillion", "b", 900), row("krillion", "c", 900, { postedAt: 5 })]))).toEqual(["1:b", "1:c", "3:a"]);
});
test("what each score is called", () => {
  expect(scoreLabel(row("wordle", "a", 3))).toBe("3/6");
  expect(scoreLabel(row("wordle", "a", 6, { solved: false }))).toBe("X/6");
  expect(scoreLabel(row("krillion", "a", 8421))).toBe("8,421 pts");
  expect(scoreLabel(row("contexto", "a", 1))).toBe("1 guess");
  expect(scoreLabel(row("contexto", "a", 45, { hints: 2 }))).toBe("45 guesses, 2 hints");
  expect(scoreLabel(row("contexto", "a", 60, { solved: false, hints: 1 }))).toBe("gave up after 60 guesses, 1 hint");
});
test("days are counted in Kuala Lumpur: 16:00 UTC is already tomorrow there", () => {
  expect(klDay(Date.UTC(2026, 11, 8, 16, 0))).toBe(klDay(Date.UTC(2026, 11, 8, 15, 59)) + 1);
});
test("today's Wordle follows the calendar: #1000 was 15 March 2024", () => {
  expect(todaysPuzzle("wordle", Date.UTC(2024, 2, 15, 4), null)).toBe(1000);
});
test("Krillion and Contexto count on from the earliest post on record; with none, today is unknown", () => {
  const anchor = { puzzle: 57, postedAt: Date.UTC(2026, 11, 8, 3) };
  expect(todaysPuzzle("krillion", Date.UTC(2026, 11, 8, 10), anchor)).toBe(57);
  expect(todaysPuzzle("contexto", Date.UTC(2026, 11, 11, 3), anchor)).toBe(60);
  expect(todaysPuzzle("krillion", Date.UTC(2026, 11, 8, 10), null)).toBeNull();
});

test("Connections: solved by fewest mistakes, then fails by most groups found", () => {
  const rows = [
    row("connections", "fail1", 4, { solved: false, hints: 1 }),
    row("connections", "two", 2, { hints: 4 }),
    row("connections", "fail3", 4, { solved: false, hints: 3 }),
    row("connections", "clean", 0, { hints: 4 }),
  ];
  expect(order(rank("connections", rows))).toEqual(["1:clean", "2:two", "3:fail3", "4:fail1"]);
  expect(scoreLabel({ game: "connections", puzzle: 1, solved: true, value: 0, hints: 4, hard: false })).toBe("perfect");
  expect(scoreLabel({ game: "connections", puzzle: 1, solved: false, value: 4, hints: 2, hard: false })).toBe("failed, 2/4 groups");
});
test("Poopdle: fewer steps, then fewer hints", () => {
  const rows = [row("poopdle", "long", 9), row("poopdle", "hinted", 5, { hints: 1 }), row("poopdle", "par", 5)];
  expect(order(rank("poopdle", rows))).toEqual(["1:par", "2:hinted", "3:long"]);
  expect(scoreLabel({ game: "poopdle", puzzle: 1, solved: true, value: 5, hints: 1, hard: false })).toBe("5 steps, 1 hint");
});
test("Connections follows the calendar: #1 was 12 June 2023", () => {
  expect(todaysPuzzle("connections", Date.UTC(2023, 5, 12, 4), null)).toBe(1);
});
