// Turn 42's large JSON answers into the small shapes the page needs.
// Nothing leaves the server that the page does not use (no phone numbers, no tokens).
import { IN_PROGRESS, groupProjects, pickCursus, splitProjects, withAllSkills, type RawProjectUser } from "../profile";
import type { Core, Me, Occupant, PeerGroup, Peer, Person, Profile, UpcomingItem } from "../types";

type RawImage = { link?: string | null; versions?: { small?: string; medium?: string } } | null;
type RawCursusUser = {
  cursus_id: number;
  begin_at: string;
  level: number;
  grade: string | null;
  end_at?: string | null;
  skills: { name: string; level: number }[];
  cursus: { name: string };
};
type RawUser = {
  id: number;
  login: string;
  email?: string | null;
  usual_full_name?: string | null;
  displayname?: string | null;
  image?: RawImage;
  correction_point?: number | null;
  wallet?: number | null;
  location?: string | null;
  cursus_users?: RawCursusUser[];
  projects_users?: RawProjectUser[];
};
type RawLocation = { host: string; begin_at: string; user: { login: string; image?: RawImage } };
type RawEvent = {
  id: number;
  name: string;
  location?: string | null;
  begin_at: string;
  end_at: string;
  nbr_subscribers?: number | null;
  max_people?: number | null;
  description?: string | null;
  kind?: string | null;
  projects?: { name: string }[] | null;
};

/**
 * 42's image server (cdn.intra.42.fr) only serves photos to intra's own pages or to a request carrying an API token,
 * so a photo embedded straight in this page arrives broken. Photos go through our /api/photo, which fetches them
 * with the app's token.
 */
function photo(image: RawImage | undefined, size: "small" | "medium"): string | null {
  const src = image?.versions?.[size] ?? image?.link ?? null;
  return src ? `/api/photo?src=${encodeURIComponent(src)}` : null;
}

function fullName(u: RawUser): string {
  return u.usual_full_name ?? u.displayname ?? u.login;
}

export function toOccupants(raw: unknown[]): Occupant[] {
  return (raw as RawLocation[]).map((l) => ({
    host: l.host,
    login: l.user.login,
    photo: photo(l.user.image, "small"),
    since: l.begin_at,
  }));
}

export function toUpcoming(events: unknown[], exams: unknown[]): UpcomingItem[] {
  const item = (kind: "event" | "exam") => (e: RawEvent): UpcomingItem => ({
    kind,
    id: e.id,
    name: e.name,
    location: e.location || null,
    beginAt: e.begin_at,
    endAt: e.end_at,
    subscribers: e.nbr_subscribers ?? 0,
    maxPeople: e.max_people ?? null,
    // 42 sends a description and a kind with events, and a list of projects with exams.
    description: kind === "event" ? e.description?.replace(/\r\n/g, "\n").trim() || null : null,
    eventKind: kind === "event" ? e.kind?.trim() || null : null,
    projects: kind === "exam" ? [...new Set((e.projects ?? []).map((p) => p.name))] : [],
  });
  return [...(events as RawEvent[]).map(item("event")), ...(exams as RawEvent[]).map(item("exam"))].sort((a, b) =>
    a.beginAt.localeCompare(b.beginAt),
  );
}

/** The id of the cursus whose level and skills we show for this person, or null if they have none. */
export function mainCursusId(user: unknown): number | null {
  return pickCursus((user as RawUser).cursus_users ?? [])?.cursus_id ?? null;
}

/** The pace system applies to the 42cursus only. */
function core(cursus: RawCursusUser | null): Core | null {
  return cursus && cursus.cursus_id === 21 ? { beginAt: cursus.begin_at, ended: Boolean(cursus.end_at) } : null;
}

/** `cursusSkillNames`: every skill of the person's cursus, so the ones not started appear at level 0. */
export function toMe(user: unknown, registeredEventIds: number[], registeredExamIds: number[], cursusSkillNames: string[] = []): Me {
  const u = user as RawUser;
  const cursus = pickCursus(u.cursus_users ?? []);
  return {
    id: u.id,
    login: u.login,
    fullName: fullName(u),
    photo: photo(u.image, "small"),
    level: cursus?.level ?? null,
    grade: cursus?.grade ?? null,
    cursusName: cursus?.cursus.name ?? null,
    core: core(cursus),
    inProgress: splitProjects(u.projects_users ?? []).inProgress,
    evalPoints: u.correction_point ?? 0,
    wallet: u.wallet ?? 0,
    host: u.location ?? null,
    // By name, so the radar's spokes stay in the same place between refreshes.
    skills: withAllSkills((cursus?.skills ?? []).map((s) => ({ name: s.name, level: s.level })), cursusSkillNames),
    projectGroups: groupProjects(u.projects_users ?? [], u.cursus_users ?? []),
    registeredEventIds,
    registeredExamIds,
  };
}

export function toProfile(user: unknown, cursusSkillNames: string[] = []): Profile {
  const u = user as RawUser;
  const cursus = pickCursus(u.cursus_users ?? []);
  const projects = splitProjects(u.projects_users ?? []);
  return {
    login: u.login,
    fullName: fullName(u),
    email: u.email ?? null,
    photo: photo(u.image, "medium"),
    level: cursus?.level ?? null,
    grade: cursus?.grade ?? null,
    core: core(cursus),
    cursusName: cursus?.cursus.name ?? null,
    host: u.location ?? null,
    wallet: u.wallet ?? 0,
    evalPoints: u.correction_point ?? 0,
    skills: withAllSkills((cursus?.skills ?? []).map((s) => ({ name: s.name, level: s.level })), cursusSkillNames).sort((a, b) => b.level - a.level),
    inProgress: projects.inProgress,
    finished: projects.finished,
    projectGroups: groupProjects(u.projects_users ?? [], u.cursus_users ?? []),
  };
}

/** The campus directory: login, name and small photo for each student. */
export function toSuggestions(raw: unknown[]): Person[] {
  return (raw as RawUser[]).map((u) => ({ login: u.login, fullName: fullName(u), photo: photo(u.image, "small") }));
}

const EXAM = /\bexam\b/i;

type RawCadet = { user: { id: number; login: string; image?: RawImage } };
type RawCurrentProject = { status: string; cursus_ids?: number[]; project: { name: string; slug?: string }; user: { id: number } };

/**
 * Active cadets grouped under the 42cursus project each is on now: projects A→Z, logins A→Z inside a group.
 * Exams are left out (they are sittings, not projects people team up on), and so are rows for anyone not on
 * the active-cadet list (blackholed, left, pisciners).
 */
export function toPeers(cadets: unknown[], projectsUsers: unknown[]): PeerGroup[] {
  const byId = new Map<number, Peer>((cadets as RawCadet[]).map((c) => [c.user.id, { login: c.user.login, photo: photo(c.user.image, "small") }]));
  const groups = new Map<string, { slug?: string; members: Map<string, Peer> }>();
  for (const row of projectsUsers as RawCurrentProject[]) {
    const peer = byId.get(row.user.id);
    if (!peer || !IN_PROGRESS.has(row.status) || !row.cursus_ids?.includes(21) || EXAM.test(row.project.name)) continue;
    if (!groups.has(row.project.name)) groups.set(row.project.name, { members: new Map() });
    const group = groups.get(row.project.name)!;
    group.slug ??= row.project.slug;
    group.members.set(peer.login, peer);
  }
  return [...groups]
    .map(([project, { slug, members }]) => ({ project, ...(slug ? { slug } : {}), cadets: [...members.values()].sort((a, b) => a.login.localeCompare(b.login)) }))
    .sort((a, b) => a.project.localeCompare(b.project, "en", { sensitivity: "base" }));
}
