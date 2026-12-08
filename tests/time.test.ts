import { weekGroup, formatWhen, formatRange, daysUntil, minutesAgo } from "@/lib/time";

// now = Mon 7 Dec 2026 10:00 in Kuala Lumpur
const now = new Date("2026-12-07T02:00:00.000Z");

test("week grouping follows KL time, Monday to Sunday", () => {
  expect(weekGroup("2026-12-08T06:30:00.000Z", now)).toBe("this"); // Tue 14:30 KL
  expect(weekGroup("2026-12-13T15:30:00.000Z", now)).toBe("this"); // Sun 23:30 KL
  expect(weekGroup("2026-12-13T16:30:00.000Z", now)).toBe("next"); // Mon 00:30 KL
  expect(weekGroup("2026-12-20T15:59:00.000Z", now)).toBe("next"); // Sun 23:59 KL
  expect(weekGroup("2026-12-20T16:00:00.000Z", now)).toBe("later");
});

test("labels", () => {
  expect(formatWhen("2026-12-07T09:00:00.000Z", now)).toBe("Today 17:00");
  expect(formatWhen("2026-12-08T06:30:00.000Z", now)).toBe("Tomorrow 14:30");
  expect(formatWhen("2026-12-11T09:45:00.000Z", now)).toBe("Fri 11 Dec 17:45");
});

test("days until blackhole counts KL calendar days", () => {
  expect(daysUntil("2027-04-20T00:42:00.000Z", now)).toBe(134);
  expect(daysUntil("2026-12-07T15:59:00.000Z", now)).toBe(0);
  expect(daysUntil("2026-12-06T02:00:00.000Z", now)).toBe(-1);
});

test("minutesAgo rounds down", () => {
  expect(minutesAgo(0, 179_999)).toBe(2);
});

test("formatRange: same day, another day, and bad data", () => {
  expect(formatRange("2026-12-11T09:45:00.000Z", "2026-12-11T11:00:00.000Z")).toBe("Fri 11 Dec, 17:45 – 19:00 (1 h 15 min)");
  expect(formatRange("2026-12-10T06:30:00.000Z", "2026-12-10T09:30:00.000Z")).toBe("Thu 10 Dec, 14:30 – 17:30 (3 h)");
  expect(formatRange("2026-12-11T09:45:00.000Z", "2026-12-11T10:30:00.000Z")).toBe("Fri 11 Dec, 17:45 – 18:30 (45 min)");
  expect(formatRange("2026-12-11T14:00:00.000Z", "2026-12-11T18:30:00.000Z")).toBe("Fri 11 Dec 22:00 – Sat 12 Dec 02:30 (4 h 30 min)");
  expect(formatRange("2026-12-11T09:45:00.000Z", "2026-12-11T09:45:00.000Z")).toBe("Fri 11 Dec, 17:45");
  expect(formatRange("2026-12-11T09:45:00.000Z", "2026-12-11T08:00:00.000Z")).toBe("Fri 11 Dec, 17:45");
});
