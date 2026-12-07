import { guarded } from "@/lib/api";
import { cached } from "@/lib/ft/cache";
import { ft } from "@/lib/ft";
import { CAMPUS_KL } from "@/lib/ft/sources";
import { toOccupants } from "@/lib/ft/trim";

export const dynamic = "force-dynamic";

/** Who is logged in at a cluster machine right now. Refreshed at most every 30 s. */
export function GET() {
  return guarded(() =>
    cached("locations", 30_000, async () =>
      toOccupants(await ft.getAll<unknown>(`/campus/${CAMPUS_KL}/locations`, { "filter[active]": "true" })),
    ),
  );
}
