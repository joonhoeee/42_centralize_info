// Reads the text a game's Share button just copied, so posting a score is one press.
// The browser decides whether a page may read the clipboard; when it says no, the paste box is still there.

type ClipboardLike = { readText?: () => Promise<string> };

export const CLIPBOARD_BLOCKED = "Your browser didn't let this page read the clipboard. Paste into the box instead.";
export const CLIPBOARD_EMPTY = "There is no text on the clipboard. Press the game's Share button first.";

export async function readClipboard(clipboard: ClipboardLike | undefined): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  if (!clipboard?.readText) return { ok: false, message: CLIPBOARD_BLOCKED };
  try {
    const text = (await clipboard.readText()).trim();
    return text ? { ok: true, text } : { ok: false, message: CLIPBOARD_EMPTY };
  } catch {
    return { ok: false, message: CLIPBOARD_BLOCKED };
  }
}
