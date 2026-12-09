import { DEFAULT_SETTINGS, parseSettings, TIME_CONTROLS } from "@/lib/chess/settings";

test("defaults fill missing fields", () => {
  expect(parseSettings({})).toEqual({ side: "random", time: "5+3", visibility: "public", rated: true, takebacks: false });
  expect(DEFAULT_SETTINGS).toEqual(parseSettings({}));
});

test("given fields are kept", () => {
  expect(parseSettings({ side: "b", time: "none", visibility: "private", rated: false, takebacks: true })).toEqual({
    side: "b",
    time: "none",
    visibility: "private",
    rated: false,
    takebacks: true,
  });
});

test("all six time controls, with their clocks", () => {
  expect(TIME_CONTROLS.map((t) => t.id)).toEqual(["1+0", "3+2", "5+3", "10+0", "15+10", "none"]);
  expect(TIME_CONTROLS.find((t) => t.id === "15+10")).toMatchObject({ baseMs: 900_000, incMs: 10_000 });
  expect(TIME_CONTROLS.find((t) => t.id === "none")).toMatchObject({ baseMs: 0, incMs: 0, label: "No clock" });
});

test("unknown values are refused", () => {
  for (const bad of [{ time: "2+1" }, { side: "red" }, { rated: "yes" }, { visibility: "secret" }, { takebacks: 1 }, null, "x", []]) {
    expect(parseSettings(bad)).toBeNull();
  }
});
