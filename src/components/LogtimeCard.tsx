"use client";

import { formatMinutes, MONTHS_SHOWN, monthsBack } from "@/lib/logtime";
import { CardStatus } from "./CardStatus";
import { usePolling } from "./usePolling";

const TEN_MINUTES = 600_000;
/** A day this long or longer gets the darkest shade. */
const FULL_SHADE_MINUTES = 600;

/** Small month calendars, each day shaded by the time spent logged in at a cluster seat. */
export function LogtimeMonths({ minutes, now }: { minutes: Record<number, number>; now: number }) {
  return (
    <div className="logtime">
      {monthsBack(new Date(now), MONTHS_SHOWN).map((m) => {
        const days = Array.from({ length: m.days }, (_, i) => ({ n: i + 1, minutes: minutes[m.firstDay + i] ?? 0 }));
        const total = days.reduce((sum, d) => sum + d.minutes, 0);
        return (
          <div className="logtime-month" key={`${m.year}-${m.month}`}>
            <div className="logtime-label">
              <b>{m.label}</b> <span className="muted">{formatMinutes(total)}</span>
            </div>
            <div className="logtime-days">
              {Array.from({ length: m.lead }, (_, i) => (
                <span key={`lead-${i}`} />
              ))}
              {days.map((d) => (
                <span
                  key={d.n}
                  className={d.minutes > 0 ? "on" : ""}
                  title={`${d.n} ${m.label}: ${formatMinutes(d.minutes)}`}
                  style={d.minutes > 0 ? { background: `color-mix(in srgb, var(--accent) ${Math.round(15 + 85 * Math.min(1, d.minutes / FULL_SHADE_MINUTES))}%, transparent)` } : undefined}
                >
                  {d.n}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function LogtimeCard({ now }: { now: number }) {
  const { env, error } = usePolling<Record<number, number>>("/api/logtime", TEN_MINUTES);
  return (
    <section className="card">
      <h2>Logtime</h2>
      {env && <LogtimeMonths minutes={env.data} now={now} />}
      <CardStatus env={env} error={error} now={now} />
    </section>
  );
}
