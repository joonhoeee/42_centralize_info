// The cached reads from 42 that more than one route needs.
import { cached } from "./cache";
import { ft } from "./index";
import { toUpcoming } from "./trim";
import type { Envelope, UpcomingItem } from "../types";

export const CAMPUS_KL = 34;
export const TEN_MINUTES = 600_000;

export function loadUpcoming(): Promise<Envelope<UpcomingItem[]>> {
  return cached("upcoming", TEN_MINUTES, async () => {
    const events = await ft.get<unknown[]>(`/campus/${CAMPUS_KL}/events`, { "filter[future]": "true" });
    const exams = await ft.get<unknown[]>(`/campus/${CAMPUS_KL}/exams`, { "filter[future]": "true" });
    return toUpcoming(events, exams);
  });
}
