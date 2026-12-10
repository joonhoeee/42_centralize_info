"use client";

import { useState } from "react";
import type { FinishedProject, ProjectGroup } from "@/lib/types";
import { ProjectName } from "./ProjectName";

/** The top of a mark bar: 125 is the best mark 42 gives with every bonus. */
const MARK_MAX = 125;

/** One finished project: its name, its mark, and a bar filled to the mark, with a tick at 100 and the bonus above it shaded darker. */
function ProjectTile({ p, login }: { p: FinishedProject; login: string }) {
  const mark = p.mark ?? 0;
  const base = Math.min(mark, 100) / MARK_MAX;
  const bonus = Math.max(0, Math.min(mark, MARK_MAX) - 100) / MARK_MAX;
  return (
    <li className={`ptile ${p.passed ? "pass" : "fail"}`} title={`${p.name}: ${p.passed ? "passed" : "failed"}${p.mark === null ? "" : `, ${p.mark}`}`}>
      <span className="ptile-name">
        <ProjectName name={p.name} slug={p.slug} login={login} />
      </span>
      <span className="ptile-mark">{p.mark ?? "–"}</span>
      <span className="pbar" aria-hidden="true">
        <span className="pbar-base" style={{ width: `${base * 100}%` }} />
        {bonus > 0 && <span className="pbar-bonus" style={{ left: `${base * 100}%`, width: `${bonus * 100}%` }} />}
      </span>
    </li>
  );
}

/**
 * A student's projects, one tab per cursus; inside a cursus the newest result is first. Used on the dashboard and on profiles.
 * Each name opens `login`'s page for that project on intra.
 */
export function ProjectsCard({ groups, login }: { groups: ProjectGroup[]; login: string }) {
  const [cursusId, setCursusId] = useState<number | null>(null);
  const group = groups.find((g) => g.cursusId === cursusId) ?? groups[0] ?? null;
  const finished = group?.finished ?? [];
  const passed = finished.filter((f) => f.passed);
  const marks = passed.map((f) => f.mark).filter((m): m is number => m !== null);
  const average = marks.length ? Math.round(marks.reduce((a, b) => a + b, 0) / marks.length) : null;

  return (
    <section className="card wide projects-card">
      <div className="projects-head">
        <h2>Projects</h2>
        {groups.length > 1 ? (
          <div className="tabs" role="tablist" aria-label="Cursus">
            {groups.map((g) => (
              <button key={g.cursusId} role="tab" aria-selected={g === group} className={g === group ? "tab on" : "tab"} onClick={() => setCursusId(g.cursusId)}>
                {g.cursusName} <span className="tab-count">{g.finished.length + g.inProgress.length}</span>
              </button>
            ))}
          </div>
        ) : (
          group && <span className="muted">{group.cursusName}</span>
        )}
      </div>

      {finished.length > 0 && (
        <div className="projects-sum">
          {/* One cell per result, oldest on the left: the run of passes and fails at a glance. */}
          <ol className="ptrail" aria-hidden="true">
            {[...finished].reverse().map((f, i) => (
              <li key={i} className={f.passed ? "pass" : "fail"} title={`${f.name}: ${f.mark ?? "–"}`} />
            ))}
          </ol>
          <span className="projects-stats">
            <span>
              <b>{passed.length}</b> passed
            </span>
            {finished.length > passed.length && (
              <span className="failed">
                <b>{finished.length - passed.length}</b> failed
              </span>
            )}
            {average !== null && (
              <span>
                average <b>{average}</b>
              </span>
            )}
          </span>
        </div>
      )}

      <ul className="ptiles">
        {(group?.inProgress ?? []).map((p, i) => (
          <li key={`now-${p.name}-${i}`} className="ptile now" title={`${p.name}: in progress`}>
            <span className="ptile-name">
              <ProjectName name={p.name} slug={p.slug} login={login} />
            </span>
            <span className="ptile-mark">in progress</span>
            <span className="pbar" aria-hidden="true" />
          </li>
        ))}
        {finished.map((f, i) => (
          <ProjectTile key={`${f.name}-${i}`} p={f} login={login} />
        ))}
      </ul>
      {finished.length === 0 && (group?.inProgress.length ?? 0) === 0 && <p className="muted">No projects yet</p>}
    </section>
  );
}
