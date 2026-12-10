// Fetching for the Projects page: the 42cursus catalogue (cached a day) and a student's attempts, trimmed.
import { ft } from "@/lib/ft";
import { cached } from "@/lib/ft/cache";
import { CAMPUS_KL, ONE_DAY } from "@/lib/ft/sources";
import { CURSUS_42, RANKS } from "./ranks";
import type { Attempt, CatalogueProject } from "./roadmap";

type RawSession = { campus_id?: number | null; cursus_id?: number | null; solo?: boolean; max_people?: number | null; estimate_time?: string | null; is_subscriptable?: boolean };
type RawProject = { id: number; slug: string; name: string; project_sessions?: RawSession[] };

const SLUG_BATCH = 6;

const hours = (estimate: string | null | undefined) => {
  const m = /^(\d+)\s*hours?$/.exec(estimate ?? "");
  return m ? Number(m[1]) : null;
};
const details = (s: RawSession | undefined) => ({ teamMax: s ? (s.solo ? 1 : (s.max_people ?? null)) : null, estimatedHours: hours(s?.estimate_time) });

/** KL's own session for 42cursus if it has one, then any KL session, then 42's global one. */
function pickSession(sessions: RawSession[] = []): RawSession | undefined {
  return (
    sessions.find((s) => s.campus_id === CAMPUS_KL && s.cursus_id === CURSUS_42) ??
    sessions.find((s) => s.campus_id === CAMPUS_KL) ??
    sessions.find((s) => s.campus_id == null)
  );
}

/**
 * Every project on the roadmap, plus the other 42cursus projects KL runs (for the "Other" row).
 * Core projects mostly run on 42's global sessions, so they are fetched by slug, not by KL's session list.
 */
export async function loadCatalogue(): Promise<CatalogueProject[]> {
  const env = await cached("projects:catalogue", ONE_DAY, async () => {
    const slugs = RANKS.flatMap((r) => r.entries.flatMap((e) => e.slugs));
    // Each project comes with every session 42 ever ran (~95 KB each): all at once takes longer than the
    // client's 10 s timeout, so ask a few at a time.
    const mapped: RawProject[] = [];
    for (let i = 0; i < slugs.length; i += SLUG_BATCH) {
      mapped.push(...(await ft.getAll<RawProject>("/projects", { "filter[slug]": slugs.slice(i, i + SLUG_BATCH).join(",") })));
    }
    const kl = await ft.getAll<RawSession & { project: { id: number; slug: string; name: string } }>("/project_sessions", {
      "filter[campus_id]": String(CAMPUS_KL),
      "filter[cursus_id]": String(CURSUS_42),
    });
    const out = new Map<string, CatalogueProject>();
    for (const p of mapped) out.set(p.slug, { id: p.id, slug: p.slug, name: p.name, ...details(pickSession(p.project_sessions)) });
    for (const s of kl) {
      if (!s.is_subscriptable || out.has(s.project.slug)) continue;
      out.set(s.project.slug, { id: s.project.id, slug: s.project.slug, name: s.project.name, ...details(s) });
    }
    return [...out.values()];
  });
  return env.data;
}

type RawProjectUser = {
  status: string;
  "validated?": boolean | null;
  final_mark: number | null;
  marked_at: string | null;
  retriable_at?: string | null;
  created_at: string;
  cursus_ids?: number[];
  project: { id: number; slug: string; name: string };
};

export function toAttempts(raw: unknown[]): Attempt[] {
  return (raw as RawProjectUser[]).map((p) => ({
    projectId: p.project.id,
    status: p.status,
    validated: p["validated?"],
    mark: p.final_mark,
    markedAt: p.marked_at,
    retriableAt: p.retriable_at ?? null,
    createdAt: p.created_at,
    cursusIds: p.cursus_ids ?? [],
  }));
}
