"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import type { ProjectState, RoadmapProject } from "@/lib/projects/roadmap";
import type { ProjectsPayload } from "@/lib/types";
import { CardStatus } from "./CardStatus";
import { useNow, usePolling } from "./usePolling";

const TEN_MINUTES = 600_000;
const DAY = 86_400_000;

const STATE_LABEL: Record<ProjectState, string> = {
  passed: "passed",
  failed: "failed",
  in_progress: "in progress",
  waiting_for_defense: "waiting for defenses",
  available: "can register",
  locked: "not yet",
};

/** A visible marker per state, so passed, failed and in progress don't differ by colour alone. */
const STATE_MARK: Record<ProjectState, string> = {
  passed: "✓",
  failed: "✗",
  in_progress: "●",
  waiting_for_defense: "◷",
  available: "+",
  locked: "–",
};

const rankLabel =(n: number) => `Rank ${String(n).padStart(2, "0")}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kuala_Lumpur" });
const isExam = (slug: string) => slug.startsWith("exam-rank");

function IntraLink({ project }: { project: RoadmapProject }) {
  return (
    <a href={project.intraUrl} target="_blank" rel="noopener noreferrer">
      Open on intra ↗
    </a>
  );
}

function teamLine(p: RoadmapProject): string | null {
  const team = p.teamMax === 1 ? "Solo" : p.teamMax ? `Teams of up to ${p.teamMax}` : null;
  const hours = p.estimatedHours ? `about ${p.estimatedHours} hours` : null;
  return [team, hours].filter(Boolean).join(" · ") || null;
}

/** What one project says and offers when its chip is opened. Actions are intra links until 42's scope test. */
export function ProjectPanel({ project: p, rank, blackholedAt, now, ended = false }: { project: RoadmapProject; rank: number; blackholedAt: string | null; now: Date; ended?: boolean }) {
  let lines: string[] = [];
  let link = <IntraLink project={p} />;
  switch (p.state) {
    case "locked":
      return (
        <div className="pj-panel" data-state="locked">
          <h3>{p.name}</h3>
          <p className="muted">{ended ? "Your 42cursus has ended" : `Opens when you finish ${rankLabel(rank - 1)}`}</p>
        </div>
      );
    case "available":
      lines = [teamLine(p) ?? ""];
      if (isExam(p.slug)) link = <Link href="/">Register in Upcoming on the Dashboard</Link>;
      break;
    case "in_progress": {
      lines = [p.since ? `In progress since ${shortDate(p.since)}` : "In progress"];
      if (blackholedAt) {
        const days = Math.ceil((new Date(blackholedAt).getTime() - now.getTime()) / DAY);
        if (days >= 0) lines.push(`${days} days to blackhole`);
      }
      break;
    }
    case "waiting_for_defense":
      lines = ["Waiting for defenses", p.since ? `Started ${shortDate(p.since)}` : ""];
      break;
    case "failed":
      lines = [`Mark ${p.mark ?? 0}`, p.retriable ? "You can retry now" : p.retriableAt ? `Retry from ${shortDate(p.retriableAt)}` : ""];
      break;
    case "passed":
      lines = [`Passed · mark ${p.mark ?? "–"}`, p.markedAt ? `Marked ${shortDate(p.markedAt)}` : ""];
      break;
  }
  return (
    <div className="pj-panel" data-state={p.state}>
      <h3>{p.name}</h3>
      {lines.filter(Boolean).map((l) => (
        <p key={l} className="muted">
          {l}
        </p>
      ))}
      <p className="pj-actions">{link}</p>
    </div>
  );
}

function Chip({ project, open, onToggle }: { project: RoadmapProject; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="pj-chip" data-state={project.state} aria-expanded={open} onClick={onToggle}>
      <span className="pj-mark" aria-hidden="true">
        {STATE_MARK[project.state]}
      </span>
      {project.name}
      {project.mark !== null && project.state !== "in_progress" ? ` · ${project.mark}` : ""}
      <span className="sr-only">{STATE_LABEL[project.state]}</span>
    </button>
  );
}

/** The roadmap (or plain lists for other cursuses). Pure enough to render on the server in tests. */
export function RoadmapView({ roadmap, others }: ProjectsPayload) {
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const now = new Date();
  const toggle = (slug: string) => setOpenSlug((s) => (s === slug ? null : slug));
  const chips = (list: RoadmapProject[]) => list.map((p) => <Chip key={p.slug} project={p} open={openSlug === p.slug} onToggle={() => toggle(p.slug)} />);
  const panelFor = (list: RoadmapProject[], rank: number) => {
    const open = list.find((p) => p.slug === openSlug);
    return open ? <ProjectPanel project={open} rank={rank} blackholedAt={roadmap?.blackholedAt ?? null} now={now} ended={roadmap?.ended ?? false} /> : null;
  };

  if (!roadmap && !others.length) return <p className="muted">You&apos;re not in a cursus with projects yet.</p>;
  return (
    <>
      {roadmap && (
        <section className="card pj-roadmap" aria-label={roadmap.cursusName}>
          <header className="pj-head">
            <h2>{roadmap.cursusName}</h2>
            <p className="muted">
              {roadmap.level !== null ? `level ${roadmap.level.toFixed(2)} · ` : ""}
              {rankLabel(roadmap.currentRank)} · {roadmap.passed} of {roadmap.total} projects passed
            </p>
            <div className="pj-bar" aria-hidden="true">
              <i style={{ width: `${roadmap.total ? (roadmap.passed / roadmap.total) * 100 : 0}%` }} />
            </div>
          </header>
          {roadmap.ranks.map((r) => {
            const all = r.entries.flatMap((e) => e.projects);
            return (
              <Fragment key={r.rank}>
                <div className="pj-rank" data-current={r.rank === roadmap.currentRank || undefined} data-locked={!r.unlocked || undefined}>
                  <h3>{rankLabel(r.rank)}</h3>
                  <div className="pj-chips">
                    {r.entries.map((e) =>
                      e.group ? (
                        <span key={e.projects[0].slug} className="pj-group" data-group aria-label="Pick one">
                          {chips(e.projects)}
                        </span>
                      ) : (
                        chips(e.projects)
                      ),
                    )}
                  </div>
                </div>
                {panelFor(all, r.rank)}
              </Fragment>
            );
          })}
          {roadmap.other.length > 0 && (
            <>
              <div className="pj-rank">
                <h3>Other</h3>
                <div className="pj-chips">{chips(roadmap.other)}</div>
              </div>
              {panelFor(roadmap.other, 0)}
            </>
          )}
        </section>
      )}
      {others.map((o) => (
        <section key={o.cursusId} className="card pj-plain">
          <h2>{o.cursusName}</h2>
          <div className="pj-chips">{chips(o.projects)}</div>
          {panelFor(o.projects, 0)}
        </section>
      ))}
    </>
  );
}

/** The Projects page body: loads /api/projects and shows the roadmap. */
export function ProjectsView() {
  const res = usePolling<ProjectsPayload>("/api/projects", TEN_MINUTES);
  const now = useNow(60_000);
  return (
    <main className="stack projects-page">
      <CardStatus env={res.env} error={res.error} now={now} />
      {res.env && <RoadmapView {...res.env.data} />}
    </main>
  );
}
