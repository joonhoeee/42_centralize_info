import { guarded } from "@/lib/api";
import { cached } from "@/lib/ft/cache";
import { ft } from "@/lib/ft";
import { loadSkillNames, loadUpcoming, TEN_MINUTES } from "@/lib/ft/sources";
import { mainCursusId, toMe } from "@/lib/ft/trim";

export const dynamic = "force-dynamic";

/** The signed-in person's own status, plus which upcoming events and exams they are registered for. */
export function GET() {
  return guarded(({ userId, login }) =>
    cached(`me:v2:${login}`, TEN_MINUTES, async () => {
      const user = await ft.get<unknown>(`/users/${login}`);
      const eventIds = (await loadUpcoming()).data.filter((i) => i.kind === "event").map((i) => i.id);
      const registrations = eventIds.length
        ? await ft.get<{ event_id: number }[]>(`/users/${userId}/events_users`, { "filter[event_id]": eventIds.join(",") })
        : [];
      const exams = await ft.get<{ id: number }[]>(`/users/${userId}/exams`, { "filter[future]": "true" });
      return toMe(
        user,
        registrations.map((r) => r.event_id),
        exams.map((e) => e.id),
        await loadSkillNames(mainCursusId(user)),
      );
    }),
  );
}
