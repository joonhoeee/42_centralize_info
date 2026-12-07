import { guarded } from "@/lib/api";
import { cached } from "@/lib/ft/cache";
import { ft } from "@/lib/ft";
import { CAMPUS_KL, TEN_MINUTES } from "@/lib/ft/sources";
import { toSuggestions } from "@/lib/ft/trim";
import { loginRange } from "@/lib/profile";
import type { Envelope, Suggestion } from "@/lib/types";

export const dynamic = "force-dynamic";

const MOST = 8;

/** 42KL students whose login starts with `?q=`, for the search drop-down. Each set of letters is asked of 42 once per ten minutes. */
export function GET(req: Request) {
  return guarded(async () => {
    const wanted = loginRange(new URL(req.url).searchParams.get("q") ?? "");
    if (!wanted) {
      const none: Envelope<Suggestion[]> = { data: [], fetchedAt: Date.now(), stale: false };
      return none;
    }
    return cached(`search:${wanted.prefix}`, TEN_MINUTES, async () =>
      toSuggestions(
        await ft.get<unknown[]>(`/campus/${CAMPUS_KL}/users`, { "range[login]": wanted.range, sort: "login", "page[size]": String(MOST) }),
      ),
    );
  });
}
