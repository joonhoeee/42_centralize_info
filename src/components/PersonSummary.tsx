import Link from "next/link";
import { Fragment } from "react";
import type { ProjectRef } from "@/lib/types";
import { Avatar } from "./Avatar";
import { ProjectName } from "./ProjectName";

export type Person = {
  login: string;
  fullName: string;
  photo: string | null;
  level: number | null;
  grade: string | null;
  inProgress: ProjectRef[];
  evalPoints: number;
  wallet: number;
};

/**
 * The lines that describe a student: name, login, level, current projects. The same on my card and on anyone's profile.
 * With `profileHref`, the photo and name link to the profile. They are separate links, not one around the whole
 * summary, because each current project links to intra and links can't sit inside links.
 */
export function PersonSummary({ person, profileHref }: { person: Person; profileHref?: string }) {
  const avatar = <Avatar photo={person.photo} login={person.login} size={56} />;
  const name = (
    <>
      <div className="name">{person.fullName}</div>
      <div className="login">{person.login}</div>
    </>
  );
  return (
    <>
      {profileHref ? (
        <Link href={profileHref} tabIndex={-1} aria-hidden="true">
          {avatar}
        </Link>
      ) : (
        avatar
      )}
      <div>
        {profileHref ? (
          <Link href={profileHref} title="Open my profile">
            {name}
          </Link>
        ) : (
          name
        )}
        <div>
          {person.level === null ? "No cursus yet" : `Level ${person.level.toFixed(2)}`}
          {person.grade ? ` · ${person.grade}` : ""}
        </div>
        <div className="muted">
          {person.inProgress.length > 0 && (
            <>
              {person.inProgress.map((p, i) => (
                <Fragment key={`${p.name}-${i}`}>
                  {i > 0 && ", "}
                  <ProjectName name={p.name} slug={p.slug} login={person.login} />
                </Fragment>
              ))}
              {" in progress · "}
            </>
          )}
          Eval pts {person.evalPoints} · Wallet {person.wallet} ₳
        </div>
      </div>
    </>
  );
}
