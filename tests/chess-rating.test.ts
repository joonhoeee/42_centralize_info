import { eloChange, kFactor, START_RATING } from "@/lib/chess/rating";

test("everyone starts at 1200", () => {
  expect(START_RATING).toBe(1200);
});

test("K is 40 for the first 20 games, then 20", () => {
  expect(kFactor(0)).toBe(40);
  expect(kFactor(19)).toBe(40);
  expect(kFactor(20)).toBe(20);
});

test("equal ratings: a win moves each by K/2, with each player's own K", () => {
  expect(eloChange({ rating: 1200, games: 0 }, { rating: 1200, games: 30 }, 1)).toEqual({ a: 20, b: -10 });
  expect(eloChange({ rating: 1200, games: 0 }, { rating: 1200, games: 0 }, 0)).toEqual({ a: -20, b: 20 });
});

test("a draw against a stronger player gains points; changes are whole numbers", () => {
  const c = eloChange({ rating: 1200, games: 25 }, { rating: 1400, games: 25 }, 0.5);
  expect(c.a).toBe(5);
  expect(c.b).toBe(-5);
});
