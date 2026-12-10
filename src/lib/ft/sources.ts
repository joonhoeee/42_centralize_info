// The cached reads from 42 that more than one route needs.
import { cached } from "./cache";
import { ft } from "./index";
import { toSuggestions, toUpcoming } from "./trim";
import type { Envelope, Suggestion, UpcomingItem } from "../types";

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
 * Every 42KL student's login and name, for searching by name (42 itself cannot search names).
 * About 22 requests, once a day; after that a search costs no requests at all.
 */
export function loadDirectory(): Promise<Envelope<Suggestion[]>> {
  return cached("directory", ONE_DAY, async () => toSuggestions(await ft.getAll<unknown>(`/campus/${CAMPUS_KL}/users`, { sort: "login" })));
}
