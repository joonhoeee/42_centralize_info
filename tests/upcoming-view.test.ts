import { groupUpcoming, isRegistered, kindLabel, openItem, peopleLine } from "@/lib/view";
import type { UpcomingItem } from "@/lib/types";

const now = new Date("2026-12-07T02:00:00.000Z"); // Mon 7 Dec 10:00 KL
const item = (id: number, kind: "event" | "exam", beginAt: string): UpcomingItem => ({
  kind, id, name: "x" + id, location: null, beginAt, endAt: beginAt, subscribers: 0, maxPeople: null, description: null, eventKind: null, projects: [],
});

test("groupUpcoming buckets by KL week and keeps time order inside each bucket", () => {
  const g = groupUpcoming(
    [
      item(1, "exam", "2026-12-08T06:30:00.000Z"),
      item(2, "event", "2026-12-11T09:45:00.000Z"),
      item(3, "event", "2026-12-13T16:30:00.000Z"), // Mon 14 Dec 00:30 KL
      item(4, "event", "2027-01-05T02:00:00.000Z"),
    ],
    now,
  );
  expect(g.this.map((i) => i.id)).toEqual([1, 2]);
  expect(g.next.map((i) => i.id)).toEqual([3]);
  expect(g.later.map((i) => i.id)).toEqual([4]);
});

test("an exam and an event at the same time both appear", () => {
  const g = groupUpcoming([item(1, "exam", "2026-12-08T06:30:00.000Z"), item(1, "event", "2026-12-08T06:30:00.000Z")], now);
  expect(g.this.map((i) => i.kind).sort()).toEqual(["event", "exam"]);
});

test("empty list gives three empty groups", () => {
  expect(groupUpcoming([], now)).toEqual({ this: [], next: [], later: [] });
});

test("isRegistered uses the server's list, unless a just-clicked change overrides it", () => {
  const me = { registeredEventIds: [1], registeredExamIds: [7] };
  expect(isRegistered(item(1, "event", "2026-12-08T06:30:00.000Z"), me, {})).toBe(true);
  expect(isRegistered(item(7, "exam", "2026-12-08T06:30:00.000Z"), me, {})).toBe(true);
  expect(isRegistered(item(7, "event", "2026-12-08T06:30:00.000Z"), me, {})).toBe(false);
  expect(isRegistered(item(1, "event", "2026-12-08T06:30:00.000Z"), me, { "event-1": false })).toBe(false);
  expect(isRegistered(item(2, "event", "2026-12-08T06:30:00.000Z"), me, { "event-2": true })).toBe(true);
  expect(isRegistered(item(2, "event", "2026-12-08T06:30:00.000Z"), null, {})).toBe(false);
});

test("peopleLine", () => {
  expect(peopleLine({ subscribers: 69, maxPeople: null })).toBe("69 registered · no limit");
  expect(peopleLine({ subscribers: 12, maxPeople: 30 })).toBe("12 of 30 places taken");
  expect(peopleLine({ subscribers: 0, maxPeople: 0 })).toBe("0 registered · no limit");
});

test("kindLabel says something only when the kind adds to 'event'", () => {
  expect(kindLabel(null)).toBeNull();
  expect(kindLabel("event")).toBeNull();
  expect(kindLabel("conference")).toBe("Conference");
  expect(kindLabel("meet_up")).toBe("Meet up");
});

test("openItem finds the open item by kind and id, and gives null once it has left the list", () => {
  const list = [item(1, "exam", "2026-12-08T06:30:00.000Z"), item(1, "event", "2026-12-08T06:30:00.000Z")];
  expect(openItem(list, "event-1")?.kind).toBe("event");
  expect(openItem(list, "exam-1")?.kind).toBe("exam");
  expect(openItem(list, "event-2")).toBeNull();
  expect(openItem(list, null)).toBeNull();
});
