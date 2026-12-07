"use client";

import Link from "next/link";
import type { ApiError, Envelope, Me } from "@/lib/types";
import { CardStatus } from "./CardStatus";
import { PersonSummary } from "./PersonSummary";
import { SkillsRadar } from "./SkillsRadar";

export function MeCard({ env, error, now }: { env: Envelope<Me> | null; error: ApiError["error"] | null; now: number }) {
  const me = env?.data;
  return (
    <section className="card">
      {me && (
        <Link href={`/u/${me.login}`} className="me" title="Open my profile">
          <PersonSummary person={me} now={now} />
        </Link>
      )}
      {me && <SkillsRadar skills={me.skills} />}
      <CardStatus env={env} error={error} now={now} />
    </section>
  );
}
