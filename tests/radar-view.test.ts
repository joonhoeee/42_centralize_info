import { radarMax, radarPoints, shortSkillName } from "@/lib/view";

const sk = (name: string, level: number) => ({ name, level });

test("radarMax: highest level rounded up to a whole number, never below 5", () => {
  expect(radarMax([sk("a", 2.57), sk("b", 3.42)])).toBe(5);
  expect(radarMax([sk("a", 7.01)])).toBe(8);
  expect(radarMax([sk("a", 6)])).toBe(6);
  expect(radarMax([])).toBe(5);
});

test("radarPoints: first spoke points straight up, spokes go clockwise, distance follows the level", () => {
  const pts = radarPoints([sk("Up", 5), sk("Right", 2.5), sk("Down", 0), sk("Left", 5)], 100);
  const xy = pts.map((p) => [Math.round(p.x) + 0, Math.round(p.y) + 0]);
  expect(xy).toEqual([[0, -100], [50, 0], [0, 0], [-100, 0]]);
  expect(pts.map((p) => [Math.round(p.axisX) + 0, Math.round(p.axisY) + 0])).toEqual([[0, -100], [100, 0], [0, 100], [-100, 0]]);
});

test("radarPoints: labels sit outside the ring and are anchored away from the chart", () => {
  const pts = radarPoints([sk("Up", 5), sk("Right", 5), sk("Down", 5), sk("Left", 5)], 100);
  expect(pts.map((p) => p.anchor)).toEqual(["middle", "start", "middle", "end"]);
  expect(pts[1].labelX).toBeGreaterThan(100);
  expect(pts[3].labelX).toBeLessThan(-100);
  expect(pts[0].labelY).toBeLessThan(-100);
});

test("radarPoints keeps name and level for the hover text", () => {
  expect(radarPoints([sk("Rigor", 3.42), sk("Unix", 1), sk("Web", 2)], 80)[0]).toMatchObject({ name: "Rigor", level: 3.42 });
});

test("shortSkillName: whole words up to 12 characters; a long first word is cut", () => {
  expect(shortSkillName("Rigor")).toBe("Rigor");
  expect(shortSkillName("Algorithms & AI")).toBe("Algorithms");
  expect(shortSkillName("Network & system administration")).toBe("Network");
  expect(shortSkillName("Object-oriented programming")).toBe("Object-orien…");
  expect(shortSkillName("Adaptation & creativity")).toBe("Adaptation");
});
