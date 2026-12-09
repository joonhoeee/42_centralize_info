"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { LAST_MILESTONE, PACES, paceStatus, type Pace, type PaceSetting, type PaceStatus } from "@/lib/pace";
import { formatDay, klDay } from "@/lib/time";
import type { Core, ProjectGroup } from "@/lib/types";
import { PersonSummary, type Person } from "./PersonSummary";

const CURSUS_42 = 21;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;
const ESTIMATE = "Worked out from the pace you set and an unofficial table of days. Freezes and bonus days are not counted: intra has the final word.";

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

/** The milestone bar: one block per milestone as scheduled, a tick on the finished ones, a line at today, and the end date. */
export function PaceBar({ status, today }: { status: PaceStatus; today: number }) {
  const from = status.segments[0].fromDay;
  const length = status.etaDay - from + 1;
  const at = Math.min(1, Math.max(0, (today - from + 0.5) / length));
  return (
    <div className="pace-bar">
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
      <p className="pace-eta">
        Common core {status.finished ? "finished" : <>expected to end {formatDay(status.etaDay)}</>}
      </p>
    </div>
  );
}

/** The big number: days left on this milestone (or over it), and what they are counted against. */
export function PaceCountdown({ status }: { status: PaceStatus }) {
  if (status.finished) {
    return (
      <div className="countdown">
        <b className="countdown-n">Done</b>
        <span>Common core finished</span>
      </div>
    );
  }
  const over = status.left < 0;
  return (
    <div className={`countdown${over ? " over" : ""}`}>
      <b className="countdown-n">{over ? `${-status.left} days over` : status.left === 0 ? "Due today" : `${status.left} days left`}</b>
      <span>
        {`Milestone ${status.milestone} deadline: `}
        <b>{formatDay(status.deadlineDay)}</b>
      </span>
      <span className="countdown-meta">
        <span>{`${status.spent} days used of ${status.allowed}`}</span>
        <span>{`Pace ${status.pace} months`}</span>
        <span className="estimate" title={ESTIMATE}>
          {status.auto ? "Milestone from your passed projects" : "Milestone set by hand"}, estimate
        </span>
      </span>
    </div>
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

/** A student's saved pace. undefined: not asked yet. null: none saved (or no database). */
function usePaceSetting(login: string | null) {
  const [setting, setSetting] = useState<PaceSetting | null | undefined>(undefined);
  useEffect(() => {
    if (!login) return;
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
      return null;
    } catch {
      return "Can't reach the server. Check your connection.";
    }
  }, []);
  return { setting, save };
}

type StripPerson = Person & { core: Core | null; projectGroups: ProjectGroup[] };

type Props = {
  /** Null while the student is still loading. */
  person: StripPerson | null;
  /** On your own strip: link to your profile, and let you set your pace. */
  editable: boolean;
  now: number;
  /** Loading and error notes for the data behind the strip. */
  children?: React.ReactNode;
};

/**
 * The top of the dashboard and of a profile: who the student is, how many days are left on their
 * milestone, and the milestone bar. The deadline part is left out for a student outside the common
 * core, or one who has not told this site their pace (on your own strip that case asks for it).
 */
export function StatusStrip({ person, editable, now, children }: Props) {
  const { setting, save } = usePaceSetting(person?.login ?? null);
  const [editing, setEditing] = useState(false);

  const core = person?.core ?? null;
  const finished = person?.projectGroups.find((g) => g.cursusId === CURSUS_42)?.finished ?? [];
  const status = core && setting ? paceStatus(setting, core, finished, new Date(now)) : null;
  const asking = editable && core !== null && setting === null;

  const who = person && (editable ? (
    <Link href={`/u/${person.login}`} className="me" title="Open my profile">
      <PersonSummary person={person} />
    </Link>
  ) : (
    <div className="me">
      <PersonSummary person={person} />
    </div>
  ));

  return (
    <section className="strip wide">
      <div className="strip-top">
        {who}
        {status && <PaceCountdown status={status} />}
        {asking && (
          <div className="countdown">
            <span>42 does not tell this site your pace. Pick the one intra shows on your profile to see your milestone deadline here.</span>
            <PacePicker setting={null} onSave={save} />
          </div>
        )}
      </div>
      {status && <PaceBar status={status} today={klDay(new Date(now))} />}
      {status && editable && (
        <div className="strip-foot">
          {editing ? (
            <PacePicker
              setting={setting ?? null}
              onSave={async (s) => {
                const problem = await save(s);
                if (!problem) setEditing(false);
                return problem;
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <button type="button" className="link" onClick={() => setEditing(true)}>
              Change pace or milestone
            </button>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
