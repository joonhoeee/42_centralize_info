"use client";

import { minutesAgo } from "@/lib/time";
import type { ApiError, Envelope } from "@/lib/types";

/** The small notes every card shares: an error when there is no data, or "data from Nm ago" when it is old. */
export function CardStatus({ env, error, now }: { env: Envelope<unknown> | null; error: ApiError["error"] | null; now: number }) {
  if (!env && error) return <p className="error">{error.message}</p>;
  if (!env) return <p className="muted">Loading…</p>;
  if (env.stale || error) return <p className="stale">data from {minutesAgo(env.fetchedAt, now)}m ago</p>;
  return null;
}
