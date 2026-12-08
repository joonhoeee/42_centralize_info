import { guarded } from "@/lib/api";
import { cached } from "@/lib/ft/cache";
import { ft } from "@/lib/ft";
import { TEN_MINUTES } from "@/lib/ft/sources";
import { dayMinutes, MONTHS_SHOWN, monthsBack } from "@/lib/logtime";

export const dynamic = "force-dynamic";

/** The signed-in student's minutes at a cluster seat per KL day, for the months the calendar shows. */
export function GET() {
  return guarded(({ login }) =>
    cached(`logtime:${login}`, TEN_MINUTES, async () => {
      const now = new Date();
      const from = new Date(monthsBack(now, MONTHS_SHOWN)[0].firstDay * 86_400_000 - 8 * 3_600_000);
      const sessions = await ft.getAll<{ begin_at: string; end_at: string | null }>(`/users/${login}/locations`, {
        "range[begin_at]": `${from.toISOString()},${now.toISOString()}`,
      });
      return dayMinutes(sessions, now);
    }),
  );
}
