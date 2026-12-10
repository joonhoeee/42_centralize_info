import { guarded } from "@/lib/api";
import { loadDirectory } from "@/lib/ft/sources";
import { matchPeople } from "@/lib/profile";
import type { Envelope, Suggestion } from "@/lib/types";

export const dynamic = "force-dynamic";
// The first search of the day loads every student from 42, which takes about a quarter of a minute.
export const maxDuration = 60;

const MOST = 20;

/**
 * 42KL students whose login or full name contains `?q=`, for the search drop-down.
 * Matching happens here against the student list we keep, so typing costs 42 nothing.
 * With no `q` it only makes sure the list is loaded.
 */
export function GET(req: Request) {
  return guarded(async () => {
    const directory = await loadDirectory();
    const found: Envelope<Suggestion[]> = {
      ...directory,
      data: matchPeople(directory.data, new URL(req.url).searchParams.get("q") ?? "", MOST).map(({ login, fullName }) => ({ login, fullName })),
    };
    return found;
  });
}
