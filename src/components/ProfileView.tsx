"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { messageFor } from "@/lib/messages";
import type { ApiError, Envelope, Profile } from "@/lib/types";
import { skillRows } from "@/lib/view";
import { Avatar } from "./Avatar";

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
  const skills = skillRows(p.skills);
  return (
    <>
      <section className="card profile-head">
        <Avatar photo={p.photo} login={p.login} size={96} />
        <div>
          <div className="name">{p.fullName}</div>
          <div className="login">
            {p.login}
            {p.email ? ` · ${p.email}` : ""}
          </div>
          <div className="facts">
            <span>{p.level === null ? "No cursus yet" : `Level ${p.level.toFixed(2)} (${p.cursusName})`}</span>
            <span>{p.host ?? "Not at a cluster"}</span>
            <span>Wallet {p.wallet} ₳</span>
            <span>Eval pts {p.evalPoints}</span>
          </div>
          <a href={`https://profile.intra.42.fr/users/${p.login}`} target="_blank" rel="noreferrer">
            Open on intra
          </a>
        </div>
      </section>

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

      <section className="card">
        <h2>Projects</h2>
        {p.inProgress.length > 0 && <p>In progress: {p.inProgress.join(", ")}</p>}
        {p.finished.length === 0 && <p className="muted">No finished projects yet</p>}
        <ul className="projects">
          {p.finished.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <span className={f.passed ? "passed" : "failed"} title={f.passed ? "Passed" : "Failed"}>
                {f.passed ? "✓" : "✗"}
              </span>
              <span>{f.name}</span>
              {!f.passed && <span className="failed">failed</span>}
              <span className="mark">{f.mark ?? "–"}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
