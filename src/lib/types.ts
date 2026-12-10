export type FloorId = "GF" | "1F" | "2F" | "3F";
export type Seat = { host: string; x: number; y: number; rotate?: number }; // rotate in degrees, around the seat's centre
export type Floor = {
  id: FloorId;
  name: string; // "182/181/180, GF"
  width: number; // the coordinate space seat positions are given in
  height: number;
  seat: { w: number; h: number };
  seats: Seat[];
};
export type Occupant = { host: string; login: string; photo: string | null; since: string };
/** A cadet as Find Peers shows them. */
export type Peer = { login: string; photo: string | null };
/** One project and the active cadets on it now. */
export type PeerGroup = { project: string; slug?: string; cadets: Peer[] };
export type UpcomingItem = {
  kind: "event" | "exam";
  id: number;
  name: string;
  location: string | null;
  beginAt: string;
  endAt: string;
  subscribers: number;
  maxPeople: number | null;
  /** Events only: 42's own text about the event, as plain text. */
  description: string | null;
  /** Events only: 42's "kind", such as "conference" or "workshop". */
  eventKind: string | null;
  /** Exams only: the names of the projects the exam covers. */
  projects: string[];
};
export type Me = {
  id: number;
  login: string;
  fullName: string;
  photo: string | null;
  level: number | null;
  grade: string | null;
  cursusName: string | null;
  core: Core | null;
  inProgress: ProjectRef[];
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
/** The student's 42cursus (the common core): when it began, and whether 42 has closed it. Null for anyone not in it. */
export type Core = { beginAt: string; ended: boolean };
/** A project by name, with 42's slug for its intra page when 42 sent one. */
export type ProjectRef = { name: string; slug?: string };
export type FinishedProject = ProjectRef & { mark: number | null; passed: boolean; markedAt: string | null };
/** One cursus's projects on a profile. */
export type ProjectGroup = { cursusId: number; cursusName: string; inProgress: ProjectRef[]; finished: FinishedProject[] };
export type Profile = {
  login: string;
  fullName: string;
  email: string | null;
  photo: string | null;
  level: number | null;
  grade: string | null;
  core: Core | null;
  cursusName: string | null;
  host: string | null;
  wallet: number;
  evalPoints: number;
  skills: { name: string; level: number }[];
  inProgress: ProjectRef[];
  finished: FinishedProject[];
  /** The same projects split by cursus, 42cursus first. */
  projectGroups: ProjectGroup[];
};
/** One line of the search drop-down. */
export type Suggestion = { login: string; fullName: string };
/** One student in the campus directory: what search needs, plus the photo the leaderboard shows. */
export type Person = Suggestion & { photo: string | null };
/** `stale` means 42 could not be reached and this is the last good answer; `staleReason` says why. */
export type Envelope<T> = { data: T; fetchedAt: number; stale: boolean; staleReason?: ErrorKind };
export type ErrorKind = "secret" | "notfound" | "ratelimit" | "upstream" | "network" | "session" | "refused";
export type ApiError = { error: { kind: ErrorKind; message: string } };
