import { CLIPBOARD_BLOCKED, CLIPBOARD_EMPTY, readClipboard } from "@/lib/games/clipboard";

test("gives back what the game copied, trimmed", async () => {
  expect(await readClipboard({ readText: async () => "  Wordle 1,234 3/6\n" })).toEqual({ ok: true, text: "Wordle 1,234 3/6" });
});
test("an empty clipboard says to press Share first", async () => {
  expect(await readClipboard({ readText: async () => "  " })).toEqual({ ok: false, message: CLIPBOARD_EMPTY });
});
test("a browser that refuses, or has no clipboard reading at all, points at the paste box", async () => {
  const refused = { ok: false, message: CLIPBOARD_BLOCKED };
  expect(await readClipboard({ readText: async () => Promise.reject(new DOMException("denied", "NotAllowedError")) })).toEqual(refused);
  expect(await readClipboard({})).toEqual(refused);
  expect(await readClipboard(undefined)).toEqual(refused);
});
