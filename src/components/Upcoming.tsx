"use client";

import { useEffect, useState } from "react";
import { formatWhen } from "@/lib/time";
import type { ApiError, Envelope, Me, UpcomingItem } from "@/lib/types";
import { agendaParts, groupUpcoming, isRegistered, kindLabel, openItem } from "@/lib/view";
import { CardStatus } from "./CardStatus";
import { EventDetails } from "./EventDetails";

/**
 * What the row leaves out (the kind of event and 42's description), folded under the row and
 * unfolded when you rest the pointer on it. Clicking the name still opens everything in a pop-up.
 */
export function AgendaMore({ item, onOpen }: { item: UpcomingItem; onOpen: () => void }) {
  const type = kindLabel(item.eventKind);
  const text = item.description?.trim();
  if (!type && !text) return null;
  return (
    <div className="agenda-more">
      <div>
        {type && <span className="agenda-type">{type}</span>}
        {text && <p className="agenda-desc">{text}</p>}
        <button type="button" className="link agenda-open" onClick={onOpen}>
          Show all details
        </button>
      </div>
    </div>
  );
}

type Props = {
  env: Envelope<UpcomingItem[]> | null;
  error: ApiError["error"] | null;
  me: Me | null;
  now: number;
  /** Called after a register / unregister so the "Registered" marks refresh. */
  onChanged: () => Promise<unknown>;
};

export function Upcoming({ env, error, me, now, onChanged }: Props) {
  const [busy, setBusy] = useState<number | null>(null);
  const [rowError, setRowError] = useState<Record<number, string>>({});
  // What we just changed, shown at once while the server's list catches up.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  // Which item's details pop-up is open, as "event-123" or "exam-45".
  const [openKey, setOpenKey] = useState<string | null>(null);
  const groups = groupUpcoming(env?.data ?? [], new Date(now));
  // Looked up again on every refresh, so the pop-up shows fresh data and closes if the item is gone.
  const opened = openItem(env?.data ?? [], openKey);
  // Forget an item that has left the list, so its pop-up does not come back by itself if the item returns.
  useEffect(() => {
    if (openKey !== null && opened === null) setOpenKey(null);
  }, [openKey, opened]);

  async function toggle(item: UpcomingItem, registered: boolean) {
    if (busy !== null) return; // ignore double clicks
    const exam = item.kind === "exam";
    if (exam && registered) return; // undoing an exam registration is only possible on intra
    if (registered && !window.confirm(`Unregister from ${item.name}?`)) return;
    if (exam && !window.confirm(`Register for ${item.name}, ${formatWhen(item.beginAt, new Date(now))}?\n\nTo unregister later you will have to use intra.`)) return;
    setBusy(item.id);
    setRowError((e) => ({ ...e, [item.id]: "" }));
    try {
      const res = await fetch(`/api/${exam ? "exams" : "events"}/${item.id}/register`, { method: registered ? "DELETE" : "POST" });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        if (body.error.kind === "session") {
          window.location.assign("/signin");
          return;
        }
        setRowError((e) => ({ ...e, [item.id]: body.error.message }));
      } else {
        setOverrides((o) => ({ ...o, [`${item.kind}-${item.id}`]: !registered }));
      }
      // Wait for the fresh list before the button can be clicked again.
      await onChanged();
      setOverrides({});
    } catch {
      setRowError((e) => ({ ...e, [item.id]: "Can't reach the server. Check your connection." }));
    } finally {
      setBusy(null);
    }
  }

  // The Register / Unregister control, shared by the row and the details pop-up.
  const action = (item: UpcomingItem, registered: boolean) =>
    item.kind === "exam" && registered ? (
      // 42 gives apps no way to undo an exam registration, so that part stays on intra.
      <a className="small" href="https://profile.intra.42.fr/" target="_blank" rel="noreferrer">
        Unregister on intra
      </a>
    ) : (
      me && (
        <button className="small" disabled={busy !== null} onClick={() => toggle(item, registered)}>
          {busy === item.id ? "…" : registered ? "Unregister" : "Register"}
        </button>
      )
    );

  const row = (item: UpcomingItem) => {
    const registered = isRegistered(item, me, overrides);
    const parts = agendaParts(item, new Date(now));
    return (
      <li key={`${item.kind}-${item.id}`}>
        <div className={`agenda ${item.kind}`}>
          <div className="agenda-date">
            <span>{parts.weekday}</span>
            <b>{parts.day}</b>
            <span>{parts.month}</span>
          </div>
          <div className="agenda-body">
            <div className="agenda-title">
              <span className="agenda-kind">{item.kind === "exam" ? "Exam" : "Event"}</span>
              <button type="button" className="event-name" title="Show details" onClick={() => setOpenKey(`${item.kind}-${item.id}`)}>
                {item.name}
              </button>
            </div>
            {item.projects.length > 0 && <div className="agenda-for">For: {item.projects.join(", ")}</div>}
            <div className="agenda-meta">
              {parts.length && <span>{parts.length}</span>}
              <span>{parts.when}</span>
              {item.location && <span>{item.location}</span>}
              <span>{parts.people}</span>
            </div>
            <AgendaMore item={item} onOpen={() => setOpenKey(`${item.kind}-${item.id}`)} />
          </div>
          <div className="agenda-side">
            {registered && <span className="registered">✓ Registered</span>}
            {action(item, registered)}
          </div>
        </div>
        {rowError[item.id] ? <p className="error">{rowError[item.id]}</p> : null}
      </li>
    );
  };

  return (
    <section className="card">
      <h2>Upcoming</h2>
      {env && (
        <ul className="events">
          {groups.this.length ? groups.this.map(row) : <li className="muted">This week: nothing posted yet</li>}
          {groups.next.length ? (
            <>
              <li className="group">Next week</li>
              {groups.next.map(row)}
            </>
          ) : (
            <li className="muted">Next week: nothing posted yet</li>
          )}
          {groups.later.length > 0 && (
            <>
              <li className="group">Later</li>
              {groups.later.map(row)}
            </>
          )}
        </ul>
      )}
      <CardStatus env={env} error={error} now={now} />
      <EventDetails
        item={opened}
        registered={opened ? isRegistered(opened, me, overrides) : false}
        error={opened ? rowError[opened.id] : undefined}
        actions={opened ? action(opened, isRegistered(opened, me, overrides)) : null}
        onClose={() => setOpenKey(null)}
      />
    </section>
  );
}
