"use client";

import { messageFor } from "@/lib/messages";
import { minutesAgo } from "@/lib/time";
import type { ApiError, Envelope } from "@/lib/types";

/** The small notes every card shares: an error when there is no data, or why and how old the data is when 42 can't be reached. */
export function CardStatus({ env, error, now }: { env: Envelope<unknown> | null; error: ApiError["error"] | null; now: number }) {
  if (!env && error) return <p className="error">{error.message}</p>;
  if (!env) return <p className="muted">Loading…</p>;
  const reason = env.staleReason ? messageFor(env.staleReason) : error?.message;
  if (env.stale || error) {
    return (
      <p className={env.staleReason === "secret" ? "error" : "stale"}>
        {reason ? `${reason} ` : ""}
        <span className="stale">data from {minutesAgo(env.fetchedAt, now)}m ago</span>
      </p>
    );
  }
  return null;
}
