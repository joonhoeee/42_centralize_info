import { guarded } from "@/lib/api";
import { cached } from "@/lib/ft/cache";
import { ft } from "@/lib/ft";
import { CAMPUS_KL, ONE_HOUR } from "@/lib/ft/sources";
import { toPeers } from "@/lib/ft/trim";
import { IN_PROGRESS } from "@/lib/profile";

export const dynamic = "force-dynamic";

const BATCH = 100;

/**
 * Every active 42KL cadet, grouped under the project they are on now. Refreshed at most once an hour.
 * About 281 active cadets: 3 requests for the cadets, then 3 batches of ids for their current projects
 * (a page or two each), so roughly 6–10 requests to 42 an hour.
 */
export function GET() {
  return guarded(() =>
    // The key names the list's rules: bump it when they change, so an old list is not served for up to an hour.
    cached("peers:v2", ONE_HOUR, async () => {
      const cadets = await ft.getAll<{ user: { id: number } }>("/cursus/21/cursus_users", {
        "filter[campus_id]": String(CAMPUS_KL),
        "filter[active]": "true",
      });
      const ids = cadets.map((c) => c.user.id);
      const rows: unknown[] = [];
      for (let i = 0; i < ids.length; i += BATCH) {
        rows.push(
          ...(await ft.getAll<unknown>("/projects_users", {
            "filter[user_id]": ids.slice(i, i + BATCH).join(","),
            "filter[status]": [...IN_PROGRESS].join(","),
          })),
        );
      }
      return toPeers(cadets, rows);
    }),
  );
}
