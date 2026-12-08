"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { messageFor } from "@/lib/messages";
import type { ApiError, Envelope, Profile } from "@/lib/types";
import { skillRows } from "@/lib/view";
import { PaceSection } from "./PaceCard";
import { PersonSummary } from "./PersonSummary";
import { ProjectsCard } from "./ProjectsCard";
import { SkillsRadar } from "./SkillsRadar";
import { useNow } from "./usePolling";

/** The second view: one student's details, skills and projects. `login` is null when the address was not a possible login. */
export function ProfileView({ login, raw }: { login: string | null; raw: string }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [problem, setProblem] = useState(login ? "" : messageFor("notfound", raw));

  useEffect(() => {
    if (!login) return;
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/users/${login}`, { cache: "no-store" });
        const body = await res.json();
        if (!alive) return;
        if (res.ok) setProfile((body as Envelope<Profile>).data);
        else if ((body as ApiError).error.kind === "session") window.location.assign("/signin");
        else setProblem((body as ApiError).error.message);
      } catch {
        if (alive) setProblem("Can't reach the server. Check your connection.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [login]);

  return (
    <main className="stack">
      <Link href="/">← Back</Link>
      {problem && <p className="error">{problem}</p>}
      {!problem && !profile && <p className="muted">Loading…</p>}
      {profile && <Details p={profile} />}
    </main>
  );
}

function Details({ p }: { p: Profile }) {
  // The bars list the skills this student has started; the radar above shows all of them.
  const skills = skillRows(p.skills.filter((s) => s.level > 0));
  const now = useNow(60_000);
  return (
    <div className="grid">
      {/* The same card as "me" on the dashboard, for this student. */}
      <section className="card">
        <div className="me">
          <PersonSummary person={p} />
        </div>
        <SkillsRadar skills={p.skills} />
        <div className="facts">
          {p.cursusName && <span>{p.cursusName}</span>}
          <span>{p.host ? `At ${p.host}` : "Not at a cluster"}</span>
          {p.email && <span>{p.email}</span>}
          <a href={`https://profile.intra.42.fr/users/${p.login}`} target="_blank" rel="noreferrer">
            Open on intra
          </a>
        </div>
      </section>
      <PaceSection login={p.login} core={p.core} groups={p.projectGroups} editable={false} now={now} />

      <section className="card">
        <h2>Skills</h2>
        {skills.length === 0 && <p className="muted">No skills yet</p>}
        {skills.map((s) => (
          <div className="skill" key={s.name}>
            <span>{s.name}</span>
            <span>{s.levelText}</span>
            <span className="bar" role="img" aria-label={`${s.percent}%`}>
              <span style={{ width: `${s.percent}%` }} />
            </span>
            <span className="muted">{s.percent}%</span>
          </div>
        ))}
      </section>

      <ProjectsCard groups={p.projectGroups} />
    </div>
  );
}
