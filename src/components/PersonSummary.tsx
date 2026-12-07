import { daysUntil, formatDate } from "@/lib/time";
import { Avatar } from "./Avatar";

export type Person = {
  login: string;
  fullName: string;
  photo: string | null;
  level: number | null;
  grade: string | null;
  blackholedAt: string | null;
  inProgress: string[];
  evalPoints: number;
  wallet: number;
};

/** The lines that describe a student: name, login, level, blackhole, current projects. The same on my card and on anyone's profile. */
export function PersonSummary({ person, now }: { person: Person; now: number }) {
  return (
    <>
      <Avatar photo={person.photo} login={person.login} size={56} />
      <div>
        <div className="name">{person.fullName}</div>
        <div className="login">{person.login}</div>
        <div>
          {person.level === null ? "No cursus yet" : `Level ${person.level.toFixed(2)}`}
          {person.grade ? ` · ${person.grade}` : ""}
        </div>
        {person.blackholedAt ? (
          <div className="blackhole">
            Blackhole in <b>{daysUntil(person.blackholedAt, new Date(now))} days</b> ({formatDate(person.blackholedAt)})
          </div>
        ) : (
          <div className="muted">No blackhole</div>
        )}
        <div className="muted">
          {person.inProgress.length > 0 && `${person.inProgress.join(", ")} in progress · `}
          Eval pts {person.evalPoints} · Wallet {person.wallet} ₳
        </div>
      </div>
    </>
  );
}
