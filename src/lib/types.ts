export type FloorId = "GF" | "1F" | "2F" | "3F";
export type Seat = { host: string; x: number; y: number; rotate?: [number, number, number] };
export type Floor = {
  id: FloorId;
  seats: Seat[];
  walls: [number, number, number, number][];
  labels: [string, number, number][];
};
export type Occupant = { host: string; login: string; photo: string | null; since: string };
export type UpcomingItem = {
  kind: "event" | "exam";
  id: number;
  name: string;
  location: string | null;
  beginAt: string;
  endAt: string;
  subscribers: number;
  maxPeople: number | null;
};
export type Me = {
  id: number;
  login: string;
  fullName: string;
  photo: string | null;
  level: number | null;
  grade: string | null;
  cursusName: string | null;
  blackholedAt: string | null;
  inProgress: string[];
  evalPoints: number;
  wallet: number;
  host: string | null;
  /** Skills of the cursus the level comes from, sorted by name. */
  skills: { name: string; level: number }[];
  /** My projects split by cursus, 42cursus first. */
  projectGroups: ProjectGroup[];
  registeredEventIds: number[];
  registeredExamIds: number[];
};
export type FinishedProject = { name: string; mark: number | null; passed: boolean; markedAt: string | null };
/** One cursus's projects on a profile. */
export type ProjectGroup = { cursusId: number; cursusName: string; inProgress: string[]; finished: FinishedProject[] };
export type Profile = {
  login: string;
  fullName: string;
  email: string | null;
  photo: string | null;
  level: number | null;
  grade: string | null;
  blackholedAt: string | null;
  cursusName: string | null;
  host: string | null;
  wallet: number;
  evalPoints: number;
  skills: { name: string; level: number }[];
  inProgress: string[];
  finished: FinishedProject[];
  /** The same projects split by cursus, 42cursus first. */
  projectGroups: ProjectGroup[];
};
/** One line of the search drop-down. */
export type Suggestion = { login: string; fullName: string };
/** `stale` means 42 could not be reached and this is the last good answer; `staleReason` says why. */
export type Envelope<T> = { data: T; fetchedAt: number; stale: boolean; staleReason?: ErrorKind };
export type ErrorKind = "secret" | "notfound" | "ratelimit" | "upstream" | "network" | "session" | "refused";
export type ApiError = { error: { kind: ErrorKind; message: string } };
