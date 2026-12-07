import { skillRows } from "@/lib/view";

test("skillRows formats level and percent", () => {
  expect(skillRows([{ name: "Rigor", level: 2.57 }, { name: "Unix", level: 1.3599999999999999 }])).toEqual([
    { name: "Rigor", levelText: "2.57", percent: 57 },
    { name: "Unix", levelText: "1.36", percent: 36 },
  ]);
});

test("skillRows on an empty list is empty", () => {
  expect(skillRows([])).toEqual([]);
});
