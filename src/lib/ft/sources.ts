// The cached reads from 42 that more than one route needs.
import { cached } from "./cache";
import { ft } from "./index";
import { toSuggestions, toUpcoming } from "./trim";
import type { Envelope, Person, UpcomingItem } from "../types";

export const CAMPUS_KL = 34;
export const TEN_MINUTES = 600_000;
export const ONE_HOUR = 3_600_000;
export const ONE_DAY = 86_400_000;

export function loadUpcoming(): Promise<Envelope<UpcomingItem[]>> {
  return cached("upcoming", TEN_MINUTES, async () => {
    const events = await ft.get<unknown[]>(`/campus/${CAMPUS_KL}/events`, { "filter[future]": "true" });
    const exams = await ft.get<unknown[]>(`/campus/${CAMPUS_KL}/exams`, { "filter[future]": "true" });
    return toUpcoming(events, exams);
  });
}

/**
 * The names of every skill in a cursus, so a radar can show the ones a person has not started.
 * Asked of 42 once a day. If it cannot be loaded the answer is an empty list: the radar then
 * shows only the person's own skills, which is better than no card at all.
 */
export async function loadSkillNames(cursusId: number | null): Promise<string[]> {
  if (cursusId === null) return [];
  try {
    const env = await cached(`skills:${cursusId}`, ONE_DAY, async () =>
      (await ft.getAll<{ name: string }>(`/cursus/${cursusId}/skills`)).map((s) => s.name),
    );
    return env.data;
  } catch {
    return [];
  }
}

/**
 * Every 42KL student's login, name and photo, for searching by name (42 itself cannot search names)
 * and for the leaderboard's pictures. About 22 requests, once a day; after that a search costs no requests at all.
 */
export function loadDirectory(): Promise<Envelope<Person[]>> {
  // The key names the entry's shape: bump it when that changes, so an old list is not served for up to a day.
  return cached("directory:v2", ONE_DAY, async () => toSuggestions(await ft.getAll<unknown>(`/campus/${CAMPUS_KL}/users`, { sort: "login" })));
}

/**
 * Each student's photo by login, from the directory. A cold directory takes about half a minute to load, so this
 * waits at most `waitMs`: past that (or if 42 is down) the answer is empty and the load carries on for next time.
 */
export async function loadPhotos(waitMs = 1500): Promise<Map<string, string | null>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), waitMs)));
  const directory = loadDirectory().catch(() => null);
  try {
    const env = await Promise.race([directory, timeout]);
    return new Map((env?.data ?? []).map((p) => [p.login, p.photo]));
  } finally {
    clearTimeout(timer);
  }
}
