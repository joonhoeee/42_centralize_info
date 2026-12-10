// The Projects page's data: the signed-in student's 42cursus roadmap, and their other cursuses as plain lists.
import { guarded } from "@/lib/api";
import { ft } from "@/lib/ft";
import { cached } from "@/lib/ft/cache";
import { TEN_MINUTES } from "@/lib/ft/sources";
import { loadCatalogue, toAttempts } from "@/lib/projects/load";
import { CURSUS_42 } from "@/lib/projects/ranks";
import { buildPlainList, buildRoadmap } from "@/lib/projects/roadmap";
import type { ProjectsPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

type RawUser = {
  cursus_users?: { cursus_id: number; level: number | null; blackholed_at: string | null; cursus: { name: string } }[];
  projects_users?: { project: { id: number; slug: string; name: string } }[];
};

export function GET() {
  return guarded(({ login }) =>
    cached(`projects:${login}`, TEN_MINUTES, async (): Promise<ProjectsPayload> => {
      const user = await ft.get<RawUser>(`/users/${login}`);
      const catalogue = await loadCatalogue();
      const attempts = toAttempts(user.projects_users ?? []);
      const cursusUsers = user.cursus_users ?? [];
      const core = cursusUsers.find((c) => c.cursus_id === CURSUS_42);
      const roadmap = buildRoadmap({
        catalogue,
        attempts,
        cursus: core ? { id: CURSUS_42, name: core.cursus.name, level: core.level, blackholedAt: core.blackholed_at } : null,
        now: new Date(),
      });
      const names = new Map((user.projects_users ?? []).map((p) => [p.project.id, { slug: p.project.slug, name: p.project.name }]));
      const others = cursusUsers.filter((c) => c.cursus_id !== CURSUS_42).map((c) => buildPlainList({ id: c.cursus_id, name: c.cursus.name }, attempts, names));
      return { roadmap, others };
    }),
  );
}
