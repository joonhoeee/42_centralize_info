"use client";

import Link from "next/link";
import { daysUntil, formatDate } from "@/lib/time";
import type { ApiError, Envelope, Me } from "@/lib/types";
import { Avatar } from "./Avatar";
import { CardStatus } from "./CardStatus";
import { SkillsRadar } from "./SkillsRadar";

export function MeCard({ env, error, now }: { env: Envelope<Me> | null; error: ApiError["error"] | null; now: number }) {
  const me = env?.data;
  return (
    <section className="card">
      {me && (
        <Link href={`/u/${me.login}`} className="me" title="Open my profile">
          <Avatar photo={me.photo} login={me.login} size={56} />
          <div>
            <div className="name">{me.fullName}</div>
            <div className="login">{me.login}</div>
            <div>
              {me.level === null ? "No cursus yet" : `Level ${me.level.toFixed(2)}`}
              {me.grade ? ` · ${me.grade}` : ""}
            </div>
            {me.blackholedAt ? (
              <div className="blackhole">
                Blackhole in <b>{daysUntil(me.blackholedAt, new Date(now))} days</b> ({formatDate(me.blackholedAt)})
              </div>
            ) : (
              <div className="muted">No blackhole</div>
            )}
            <div className="muted">
              {me.inProgress.length > 0 && `${me.inProgress.join(", ")} in progress · `}
              Eval pts {me.evalPoints} · Wallet {me.wallet} ₳
            </div>
          </div>
        </Link>
      )}
      {me && <SkillsRadar skills={me.skills} />}
      <CardStatus env={env} error={error} now={now} />
    </section>
  );
}
