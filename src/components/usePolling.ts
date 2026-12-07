"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiError, Envelope } from "@/lib/types";

/**
 * Fetch `url` now and then every `everyMs`, pausing while the tab is hidden.
 * Keeps the last good answer when a later fetch fails, so the page never goes blank.
 */
export function usePolling<T>(url: string, everyMs: number) {
  const [env, setEnv] = useState<Envelope<T> | null>(null);
  const [error, setError] = useState<ApiError["error"] | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch(url, { cache: "no-store" });
      const body = await res.json();
      if (!alive.current) return;
      if (res.ok) {
        setEnv(body as Envelope<T>);
        setError(null);
      } else {
        const err = (body as ApiError).error;
        if (err.kind === "session") {
          window.location.assign("/signin");
          return;
        }
        setError(err);
      }
    } catch {
      if (alive.current) setError({ kind: "network", message: "Can't reach the server. Check your connection." });
    }
  }, [url]);

  useEffect(() => {
    alive.current = true;
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, everyMs);
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive.current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, everyMs]);

  return { env, error, reload: load };
}

/** The current time, re-read every `everyMs`, for "updated 12s ago" labels. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
