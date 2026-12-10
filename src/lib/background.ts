// The page background a student picks. It is kept in their browser only (localStorage), so nothing is
// stored on the server: a different computer or browser starts from the plain background.

export const BACKGROUNDS = [
  { id: "plain", label: "Plain" },
  { id: "tide", label: "Teal" },
  { id: "cluster", label: "Cluster floor" },
  { id: "hole", label: "Black hole" },
  { id: "photo", label: "Your photo" },
] as const;

export type BackgroundId = (typeof BACKGROUNDS)[number]["id"];

export const CHOICE_KEY = "bg-choice";
export const PHOTO_KEY = "bg-photo";

/** Backgrounds with a picture or pattern behind the content: the page's sections get a panel so the text stays readable. */
export const BUSY: readonly BackgroundId[] = ["cluster", "hole", "photo"];

/** The longest side of a stored photo, in pixels: enough for a large screen, small enough for the browser's storage. */
export const PHOTO_MAX_SIDE = 1920;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

export function isBackgroundId(value: unknown): value is BackgroundId {
  return BACKGROUNDS.some((b) => b.id === value);
}

/** The saved choice, falling back to plain when nothing (or something unusable) is saved, or "photo" is saved without a photo. */
export function readBackground(store: Storage | null): { id: BackgroundId; photo: string | null } {
  try {
    const id = store?.getItem(CHOICE_KEY);
    const photo = store?.getItem(PHOTO_KEY) ?? null;
    if (!isBackgroundId(id) || (id === "photo" && !photo)) return { id: "plain", photo };
    return { id, photo };
  } catch {
    // Storage can be blocked (private windows, site data turned off): the plain background is fine.
    return { id: "plain", photo: null };
  }
}

/** Show a background on the page: an attribute for the CSS, and the photo as a CSS variable. */
export function applyBackground(root: HTMLElement, id: BackgroundId, photo: string | null) {
  root.dataset.bg = id;
  if (BUSY.includes(id)) root.dataset.busy = "";
  else delete root.dataset.busy;
  if (id === "photo" && photo) root.style.setProperty("--bg-photo", `url("${photo}")`);
  else root.style.removeProperty("--bg-photo");
}

/**
 * The same as readBackground + applyBackground, as a tiny script for the page's <head>, so the saved
 * background is on screen from the first paint instead of flashing plain first.
 */
export const BACKGROUND_BOOT = `(function(){try{var s=localStorage,b=s.getItem(${JSON.stringify(CHOICE_KEY)}),p=s.getItem(${JSON.stringify(PHOTO_KEY)}),ok=${JSON.stringify(BACKGROUNDS.map((b) => b.id))};if(ok.indexOf(b)<0||(b==="photo"&&!p))return;var r=document.documentElement;r.dataset.bg=b;if(${JSON.stringify(BUSY)}.indexOf(b)>=0)r.dataset.busy="";if(b==="photo")r.style.setProperty("--bg-photo",'url("'+p+'")');}catch(e){}})();`;

/** Shrink a picked picture to at most PHOTO_MAX_SIDE on its longest side, as a JPEG data URL. */
export async function shrinkPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Pick a picture file, such as a JPEG or PNG.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("That picture can't be opened. Try a JPEG or PNG.");
  });
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}
