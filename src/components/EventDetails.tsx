"use client";

import { useEffect, useRef } from "react";
import { formatRange } from "@/lib/time";
import type { UpcomingItem } from "@/lib/types";
import { kindLabel, peopleLine } from "@/lib/view";

type Props = {
  /** The event or exam to show. Null means the pop-up is closed. */
  item: UpcomingItem | null;
  registered: boolean;
  /** What went wrong the last time this item was registered or unregistered, if anything. */
  error?: string;
  /** The same Register / Unregister control the row shows. */
  actions?: React.ReactNode;
  onClose: () => void;
};

/** A pop-up over the page with everything 42 says about one upcoming event or exam. */
export function EventDetails({ item, registered, error, actions, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Where the mouse button went down, so dragging to select text and letting go outside the box does not close it.
  const pressedOutside = useRef(false);
  const key = item ? `${item.kind}-${item.id}` : null;

  // The browser's own dialog gives the dimmed page behind, Esc to close and keyboard focus kept inside.
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, [key]);

  if (!item) return null;
  const type = kindLabel(item.eventKind);

  return (
    <dialog
      ref={dialog}
      className="details"
      aria-labelledby="details-name"
      onClose={onClose}
      // The dialog element itself is only hit on the dimmed page around the box.
      onMouseDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (pressedOutside.current && e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="details-box">
        <div className="details-head">
          <span className={`tag ${item.kind}`}>{item.kind === "exam" ? "Exam" : "Event"}</span>
          <h3 id="details-name">{item.name}</h3>
          <button type="button" className="details-close" aria-label="Close" onClick={() => dialog.current?.close()}>
            ✕
          </button>
        </div>
        <p className="details-when">{formatRange(item.beginAt, item.endAt)}</p>
        {item.location && <p>{item.location}</p>}
        <p>
          {peopleLine(item)}
          {registered && <span className="registered"> ✓ Registered</span>}
        </p>
        {type && <p className="muted">{type}</p>}
        {item.description && <p className="details-text">{item.description}</p>}
        {item.projects.length > 0 && <p>{`Projects: ${item.projects.join(", ")}`}</p>}
        {error ? <p className="error">{error}</p> : null}
        <div className="details-foot">
          <span>{actions}</span>
          {item.kind === "event" && (
            <a href={`https://profile.intra.42.fr/events/${item.id}`} target="_blank" rel="noreferrer">
              Open on intra ↗
            </a>
          )}
        </div>
      </div>
    </dialog>
  );
}
