import { mainCursusId, toOccupants, toUpcoming, toMe, toProfile } from "@/lib/ft/trim";
import full from "./fixtures/user-full.json";
import bare from "./fixtures/user-bare.json";
import locations from "./fixtures/locations.json";
import events from "./fixtures/events.json";
import exams from "./fixtures/exams.json";

// Photos are off unless FT_PHOTOS=on (42's image server only serves a logged-in intra browser).
beforeEach(() => vi.stubEnv("FT_PHOTOS", "on"));
afterEach(() => vi.unstubAllEnvs());

test("toOccupants keeps host, login, small photo and start time; missing photo → null", () => {
  expect(toOccupants(locations)).toEqual([
    { host: "u82z05s02", login: "alice", photo: "https://cdn.example/small_alice.jpg", since: "2026-12-07T01:00:00.000Z" },
    { host: "u99z01s01", login: "carol", photo: "https://cdn.example/small_carol.jpg", since: "2026-12-07T01:10:00.000Z" },
    { host: "u81z10s05", login: "bob", photo: null, since: "2026-12-07T01:20:00.000Z" },
  ]);
});

test("toUpcoming merges events and exams, soonest first, tagging kind", () => {
  expect(toUpcoming(events, exams)).toEqual([
    { kind: "exam", id: 32944, name: "Cadet Ranking Exam", location: "181-GF", beginAt: "2026-12-08T06:30:00.000Z", endAt: "2026-12-08T09:30:00.000Z", subscribers: 0, maxPeople: null, description: null, eventKind: null, projects: ["Exam Rank 02", "Exam Rank 03"] },
    { kind: "event", id: 46174, name: "Wrapped Townhall", location: "42KL Lobby", beginAt: "2026-12-11T09:45:00.000Z", endAt: "2026-12-11T11:00:00.000Z", subscribers: 64, maxPeople: null, description: "Join us as we host our last townhall of the year! \n\nDon't miss out!", eventKind: "conference", projects: [] },
  ]);
});

test("toUpcoming: missing or blank details become null and an empty list", () => {
  const [e] = toUpcoming([{ id: 1, name: "x", begin_at: "2026-12-11T09:45:00.000Z", end_at: "2026-12-11T11:00:00.000Z", description: "  \r\n ", kind: "" }], []);
  expect([e.description, e.eventKind, e.projects]).toEqual([null, null, []]);
});

test("toMe on a full user", () => {
  expect(toMe(full, [46174], [])).toEqual({
    id: 101,
    login: "alice",
    fullName: "Alice Tan",
    photo: "https://cdn.example/small_alice.jpg",
    level: 3.05,
    grade: "Cadet",
    cursusName: "42cursus",
    core: { beginAt: "2026-08-01T00:00:00.000Z", ended: false },
    inProgress: ["A-Maze-ing"],
    evalPoints: 10,
    wallet: 175,
    host: "u82z05s02",
    skills: expect.any(Array),
    projectGroups: expect.any(Array),
    registeredEventIds: [46174],
    registeredExamIds: [],
  });
});

test("toMe on a bare user falls back", () => {
  expect(toMe(bare, [], [])).toMatchObject({
    fullName: "Bob Lee",
    photo: null,
    level: 0,
    grade: null,
    cursusName: "C Piscine",
    core: null,
    inProgress: [],
    host: null,
  });
});

test("toProfile lists skills highest first and never includes phone", () => {
  const p = toProfile(full);
  expect(p.skills.map((s) => s.name)).toEqual(["Algorithms & AI", "Rigor", "Unix"]);
  expect(p.email).toBe("alice@student.42kl.edu.my");
  expect(p.photo).toBe("https://cdn.example/medium_alice.jpg");
  expect(p.finished.map((f) => [f.name, f.passed])).toEqual([["ft_printf", false], ["Libft", true]]);
  expect(JSON.stringify(p)).not.toMatch(/phone|hidden/i);
});

test("toProfile on a bare user: empty skills, empty finished, cursus name shown", () => {
  expect(toProfile(bare)).toMatchObject({ login: "bob", fullName: "Bob Lee", skills: [], finished: [], inProgress: [], cursusName: "C Piscine", photo: null, host: null });
});

test("by default no photo addresses are sent, so the page draws initials instead of broken images", () => {
  vi.stubEnv("FT_PHOTOS", "");
  expect(toOccupants(locations).map((o) => o.photo)).toEqual([null, null, null]);
  expect(toMe(full, [], []).photo).toBeNull();
  expect(toProfile(full).photo).toBeNull();
});

test("toMe carries the skills of the cursus the level comes from, sorted by name", () => {
  expect(toMe(full, [], []).skills).toEqual([
    { name: "Algorithms & AI", level: expect.any(Number) },
    { name: "Rigor", level: 2.57 },
    { name: "Unix", level: expect.any(Number) },
  ]);
  expect(toMe(bare, [], []).skills).toEqual([]);
});

test("toProfile carries what the Me card shows: grade and the start of the common core", () => {
  expect(toProfile(full)).toMatchObject({ grade: "Cadet", core: { beginAt: "2026-08-01T00:00:00.000Z", ended: false } });
  expect(toProfile(bare)).toMatchObject({ grade: null, core: null });
});

test("toMe / toProfile fill in the cursus's other skills at level 0 when given its skill names", () => {
  const names = ["Rigor", "Unix", "Algorithms & AI", "Web", "Security"];
  expect(toMe(full, [], [], names).skills.map((s) => [s.name, s.level > 0])).toEqual([
    ["Algorithms & AI", true], ["Rigor", true], ["Security", false], ["Unix", true], ["Web", false],
  ]);
  expect(toProfile(full, names).skills).toHaveLength(5);
});

test("toProfile groups projects by cursus", () => {
  const groups = toProfile(full).projectGroups;
  expect(groups.map((g) => g.cursusName)).toEqual(["42cursus", "C Piscine"]);
  expect(groups[0].finished.map((f) => f.name)).toEqual(["ft_printf", "Libft"]);
  expect(groups[0].inProgress).toEqual(["A-Maze-ing"]);
});

test("mainCursusId: the cursus whose level is shown", () => {
  expect(mainCursusId(full)).toBe(21);
  expect(mainCursusId(bare)).toBe(9);
  expect(mainCursusId({ id: 1, login: "x" })).toBeNull();
});

test("toMe groups my own projects by cursus, the same as a profile", () => {
  expect(toMe(full, [], []).projectGroups).toEqual(toProfile(full).projectGroups);
  expect(toMe(bare, [], []).projectGroups.map((g) => g.cursusName)).toEqual(["C Piscine"]);
});
