import { isRanked, RANKED_DURATION } from "@/lib/rush/engine";
import { MAX_RAW, MAX_WPM, plausibleRush, rushScore } from "@/lib/rush/rules";

const good = { duration: 30 as const, chars: 250, keystrokes: 270, correct: 262 };

test("a run the game can produce is accepted, and its score is worked out on the server", () => {
  expect(plausibleRush(good)).toBe(true);
  expect(rushScore(good)).toEqual({ wpm: 100, accuracy: 97 }); // 250 / 5 / 0.5; 262 / 270
  expect(plausibleRush({ ...good, chars: 0, keystrokes: 1, correct: 0 })).toBe(true);
  expect(plausibleRush({ duration: 30, chars: 500, keystrokes: 500, correct: 500 })).toBe(true); // 200 wpm, perfect
});

test("the limits: no human types faster than this", () => {
  expect(MAX_WPM).toBe(300);
  expect(MAX_RAW).toBe(350);
  expect(plausibleRush({ duration: 30, chars: 750, keystrokes: 750, correct: 750 })).toBe(true); // exactly 300
  expect(plausibleRush({ duration: 30, chars: 760, keystrokes: 760, correct: 760 })).toBe(false); // 304 wpm
  expect(plausibleRush({ duration: 30, chars: 700, keystrokes: 900, correct: 880 })).toBe(false); // 360 raw
});

test("only 30-second runs are ranked; 15 and 60 are practice, and the board refuses them", () => {
  expect(RANKED_DURATION).toBe(30);
  expect([15, 30, 60].map(isRanked)).toEqual([false, true, false]);
  expect(plausibleRush({ ...good, duration: 15 })).toBe(false);
  expect(plausibleRush({ duration: 60, chars: 1000, keystrokes: 1000, correct: 1000 })).toBe(false);
});

test("results it cannot produce are refused", () => {
  for (const bad of [
    null, "x", {}, [], { ...good, duration: 45 }, { ...good, duration: "30" }, { ...good, chars: -1 }, { ...good, chars: 2.5 },
    { ...good, keystrokes: 0, correct: 0, chars: 0 }, // nothing typed
    { ...good, correct: 271 }, // more correct keystrokes than keystrokes
    { ...good, chars: 263 }, // more counted characters than correct keystrokes
    { ...good, chars: undefined },
  ]) expect(plausibleRush(bad), JSON.stringify(bad)).toBe(false);
});
