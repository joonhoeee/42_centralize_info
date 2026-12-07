"use client";

import { useState } from "react";
import type { ProjectGroup } from "@/lib/types";

/** A student's projects, one tab per cursus; inside a cursus the newest result is on top. Used on the dashboard and on profiles. */
export function ProjectsCard({ groups }: { groups: ProjectGroup[] }) {
  const [cursusId, setCursusId] = useState<number | null>(null);
  const group = groups.find((g) => g.cursusId === cursusId) ?? groups[0] ?? null;
  return (
    <section className="card wide">
      <h2>Projects</h2>
      {groups.length > 1 && (
        <div className="tabs" role="tablist" aria-label="Cursus">
          {groups.map((g) => (
            <button key={g.cursusId} role="tab" aria-selected={g === group} className={g === group ? "tab on" : "tab"} onClick={() => setCursusId(g.cursusId)}>
              {g.cursusName} · {g.finished.length + g.inProgress.length}
            </button>
          ))}
        </div>
      )}
      {group && groups.length === 1 && <p className="muted">{group.cursusName}</p>}
      {group && group.inProgress.length > 0 && <p>In progress: {group.inProgress.join(", ")}</p>}
      {(!group || group.finished.length === 0) && <p className="muted">No finished projects yet</p>}
      <ul className="projects">
        {(group?.finished ?? []).map((f, i) => (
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
  );
}
