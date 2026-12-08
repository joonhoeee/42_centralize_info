"use client";

import { useCallback, useEffect, useState } from "react";
import { LAST_MILESTONE, PACES, paceStatus, type Pace, type PaceSetting, type PaceStatus } from "@/lib/pace";
import { formatDay, klDay } from "@/lib/time";
import type { Core, ProjectGroup } from "@/lib/types";

const CURSUS_42 = 21;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;
const ESTIMATE = "Worked out from the pace you set and an unofficial table of days. Freezes and bonus days are not counted: intra has the final word.";

/** The ring from intra's pace box: days spent on this milestone out of the days it allows. */
export function PaceRing({ status }: { status: PaceStatus }) {
  const r = 52;
  const around = 2 * Math.PI * r;
  const share = status.allowed > 0 ? Math.min(1, Math.max(0, status.spent / status.allowed)) : 1;
  const over = status.left < 0;
  return (
    <div className={`pace-ring${over ? " over" : ""}`}>
      <svg viewBox="0 0 120 120" role="img" aria-label={`${status.spent} days spent out of ${status.allowed}`}>
        <circle cx="60" cy="60" r={r} className="track" />
        <circle cx="60" cy="60" r={r} className="spent" strokeDasharray={`${share * around} ${around}`} transform="rotate(-90 60 60)" />
      </svg>
      <div className="pace-ring-text">
        <b>{status.spent} days</b>
        <span>On {status.allowed}</span>
      </div>
    </div>
  );
}

/** Where each month starts along the bar, as a share of its length. */
export function barMonths(fromDay: number, toDay: number): { label: string; at: number }[] {
  const out: { label: string; at: number }[] = [];
  const first = new Date(fromDay * DAY_MS);
  for (let y = first.getUTCFullYear(), m = first.getUTCMonth(); ; m++) {
    const day = Date.UTC(y, m, 1) / DAY_MS;
    if (day > toDay) break;
    out.push({ label: MONTHS[((m % 12) + 12) % 12], at: Math.max(0, (day - fromDay) / (toDay - fromDay + 1)) });
  }
  return out;
}

/** The full-width bar from intra: one block per milestone as scheduled, a tick on the finished ones, a line at today. */
export function PaceBar({ status, today }: { status: PaceStatus; today: number }) {
  const from = status.segments[0].fromDay;
  const length = status.etaDay - from + 1;
  const at = Math.min(1, Math.max(0, (today - from + 0.5) / length));
  return (
    <div className="pace-bar wide">
      <div className="pace-eta">
        <span>Common core ETA</span>
        <b>{status.finished ? "Finished" : formatDay(status.etaDay)}</b>
      </div>
      <div className="pace-track">
        <div className="pace-months" aria-hidden="true">
          {barMonths(from, status.etaDay).map((m, i) => (
            <span key={i} style={{ left: `${m.at * 100}%` }}>
              {m.label}
            </span>
          ))}
        </div>
        <ol className="pace-blocks">
          {status.segments.map((s) => {
            const done = status.finished || s.done;
            return (
              <li
                key={s.n}
                className={done ? "done" : s.n === status.milestone ? "current" : ""}
                style={{ flexGrow: s.toDay - s.fromDay + 1 }}
                title={`Milestone ${s.n}: due ${formatDay(s.toDay)}${done ? " (done)" : ""}`}
              >
                <span className="mark">{done ? "✓" : ""}</span>
                <span className="label">
                  <span className="word">Milestone </span>
                  {s.n}
                </span>
              </li>
            );
          })}
        </ol>
        {!status.finished && <div className="pace-today" style={{ left: `${at * 100}%` }} title="Today" />}
      </div>
    </div>
  );
}

/** Intra's pace box: the pace, this milestone's deadline, and the ring. */
export function PaceBox({ status, children }: { status: PaceStatus; children?: React.ReactNode }) {
  const over = status.left < 0;
  return (
    <section className="card pace-card">
      <div className="pace-head">
        <div className="pace-pace">
          <span>Pace</span>
          <b>{status.pace}</b>
        </div>
        {status.finished ? (
          <div className="pace-deadline">
            <span>Common core finished</span>
          </div>
        ) : (
          <div className="pace-deadline">
            <span>Milestone {status.milestone} deadline:</span>
            <b>{formatDay(status.deadlineDay)}</b>
          </div>
        )}
      </div>
      {!status.finished && (
        <div className="pace-body">
          <div>
            <div className="muted pace-caption">Elapsed time</div>
            <PaceRing status={status} />
          </div>
          <div className="pace-left">
            <b className={over ? "over" : ""}>{over ? `${-status.left} days over` : status.left === 0 ? "Due today" : `${status.left} days left`}</b>
            <span className="muted">
              {status.auto ? "Milestone worked out from your passed projects" : "Milestone set by hand"}
              {" · "}
              <span className="estimate" title={ESTIMATE}>
                estimate
              </span>
            </span>
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

/** Choosing a pace, and optionally the milestone when the site cannot tell it. */
function PacePicker({ setting, onSave, onCancel }: { setting: PaceSetting | null; onSave: (s: PaceSetting) => Promise<string | null>; onCancel?: () => void }) {
  const [pace, setPace] = useState<Pace>(setting?.pace ?? 22);
  const [milestone, setMilestone] = useState<number | null>(setting?.milestone ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      className="pace-picker"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setProblem(await onSave({ pace, milestone }));
        setBusy(false);
      }}
    >
      <label>
        Pace{" "}
        <select value={pace} onChange={(e) => setPace(Number(e.target.value) as Pace)}>
          {PACES.map((p) => (
            <option key={p} value={p}>
              {p} months
            </option>
          ))}
        </select>
      </label>
      <label>
        Milestone{" "}
        <select value={milestone ?? "auto"} onChange={(e) => setMilestone(e.target.value === "auto" ? null : Number(e.target.value))}>
          <option value="auto">Auto</option>
          {Array.from({ length: LAST_MILESTONE + 1 }, (_, n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <button className="small primary" disabled={busy}>
        {busy ? "…" : "Save"}
      </button>
      {onCancel && (
        <button type="button" className="small" onClick={onCancel}>
          Cancel
        </button>
      )}
      {problem && <p className="error">{problem}</p>}
    </form>
  );
}

type Props = { login: string; core: Core | null; groups: ProjectGroup[]; editable: boolean; now: number };

/**
 * The pace box and the milestone bar for one student: two cells of the page's grid.
 * Nothing is drawn for a student outside the common core, or one who has not told this site their pace
 * (on your own card that case shows the picker instead).
 */
export function PaceSection({ login, core, groups, editable, now }: Props) {
  // undefined: not asked yet. null: no pace saved (or no database).
  const [setting, setSetting] = useState<PaceSetting | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/pace?login=${encodeURIComponent(login)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => alive && setSetting(body as PaceSetting | null))
      .catch(() => alive && setSetting(null));
    return () => {
      alive = false;
    };
  }, [login]);

  const save = useCallback(async (next: PaceSetting): Promise<string | null> => {
    try {
      const res = await fetch("/api/pace", { method: "PUT", body: JSON.stringify(next) });
      if (!res.ok) return ((await res.json()) as { error: { message: string } }).error.message;
      setSetting(next);
      setEditing(false);
      return null;
    } catch {
      return "Can't reach the server. Check your connection.";
    }
  }, []);

  if (!core || setting === undefined) return null;
  if (setting === null) {
    if (!editable) return null;
    return (
      <section className="card pace-card">
        <h2>Pace</h2>
        <p className="muted">42 does not tell this site your pace. Pick the one intra shows on your profile to see your milestone deadline here.</p>
        <PacePicker setting={null} onSave={save} />
      </section>
    );
  }
  const finished = groups.find((g) => g.cursusId === CURSUS_42)?.finished ?? [];
  const status = paceStatus(setting, core, finished, new Date(now));
  return (
    <>
      <PaceBox status={status}>
        {editable &&
          (editing ? (
            <PacePicker setting={setting} onSave={save} onCancel={() => setEditing(false)} />
          ) : (
            <button type="button" className="small pace-change" onClick={() => setEditing(true)}>
              Change pace or milestone
            </button>
          ))}
      </PaceBox>
      <PaceBar status={status} today={klDay(new Date(now))} />
    </>
  );
}
