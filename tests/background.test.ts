import { applyBackground, BACKGROUND_BOOT, CHOICE_KEY, PHOTO_KEY, readBackground } from "@/lib/background";

function memory(values: Record<string, string> = {}) {
  const data = { ...values };
  return {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  };
}

function fakeRoot() {
  const props: Record<string, string> = {};
  return {
    dataset: {} as Record<string, string>,
    style: { setProperty: (k: string, v: string) => void (props[k] = v), removeProperty: (k: string) => void delete props[k] },
    props,
  };
}

test("a saved preset is read back; nothing saved, junk, or blocked storage give plain", () => {
  expect(readBackground(memory({ [CHOICE_KEY]: "hole" })).id).toBe("hole");
  expect(readBackground(memory()).id).toBe("plain");
  expect(readBackground(memory({ [CHOICE_KEY]: "neon-pink" })).id).toBe("plain");
  expect(readBackground(null).id).toBe("plain");
  const blocked = { getItem: () => { throw new Error("denied"); }, setItem: () => {}, removeItem: () => {} };
  expect(readBackground(blocked)).toEqual({ id: "plain", photo: null });
});

test("the photo choice needs a saved photo", () => {
  expect(readBackground(memory({ [CHOICE_KEY]: "photo" })).id).toBe("plain");
  expect(readBackground(memory({ [CHOICE_KEY]: "photo", [PHOTO_KEY]: "data:image/jpeg;base64,AAAA" }))).toEqual({ id: "photo", photo: "data:image/jpeg;base64,AAAA" });
});

test("busy backgrounds mark the page for panels, and only the photo sets the photo variable", () => {
  const root = fakeRoot();
  applyBackground(root as unknown as HTMLElement, "photo", "data:x");
  expect(root.dataset).toEqual({ bg: "photo", busy: "" });
  expect(root.props["--bg-photo"]).toBe('url("data:x")');
  applyBackground(root as unknown as HTMLElement, "tide", "data:x");
  expect(root.dataset).toEqual({ bg: "tide" });
  expect(root.props["--bg-photo"]).toBeUndefined();
});

test("the head script applies the same choice before the page draws", () => {
  const run = (saved: Record<string, string>) => {
    const root = fakeRoot();
    new Function("localStorage", "document", BACKGROUND_BOOT)(memory(saved), { documentElement: root });
    return root;
  };
  expect(run({ [CHOICE_KEY]: "cluster" }).dataset).toEqual({ bg: "cluster", busy: "" });
  expect(run({ [CHOICE_KEY]: "tide" }).dataset).toEqual({ bg: "tide" });
  expect(run({ [CHOICE_KEY]: "photo" }).dataset).toEqual({});
  expect(run({ [CHOICE_KEY]: "photo", [PHOTO_KEY]: "data:y" }).props["--bg-photo"]).toBe('url("data:y")');
  expect(run({ [CHOICE_KEY]: "nope" }).dataset).toEqual({});
});
