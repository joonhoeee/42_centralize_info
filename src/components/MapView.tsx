"use client";

import Link from "next/link";
import type { Me, Occupant } from "@/lib/types";
import { ClusterMap } from "./ClusterMap";
import { useNow, usePolling } from "./usePolling";

const THIRTY_SECONDS = 30_000;
const TEN_MINUTES = 600_000;

/** The cluster map on its own page, so 42 is only asked who is where while someone is actually looking. */
export function MapView() {
  const me = usePolling<Me>("/api/me", TEN_MINUTES);
  const locations = usePolling<Occupant[]>("/api/locations", THIRTY_SECONDS);
  const now = useNow(1000);
  return (
    <main className="stack map-page">
      <Link href="/">← Back</Link>
      <ClusterMap env={locations.env} error={locations.error} me={me.env ? { login: me.env.data.login, host: me.env.data.host } : null} now={now} />
    </main>
  );
}
