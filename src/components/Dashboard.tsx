"use client";

import Link from "next/link";
import type { Me, UpcomingItem } from "@/lib/types";
import { MeCard } from "./MeCard";
import { ProjectsCard } from "./ProjectsCard";
import { SearchBox } from "./SearchBox";
import { Upcoming } from "./Upcoming";
import { useNow, usePolling } from "./usePolling";

const TEN_MINUTES = 600_000;

/** The first view: my status, upcoming events, student search, and the way to the cluster map. */
export function Dashboard() {
  const me = usePolling<Me>("/api/me", TEN_MINUTES);
  const upcoming = usePolling<UpcomingItem[]>("/api/upcoming", TEN_MINUTES);
  const now = useNow(1000);

  return (
    <div className="grid">
      <MeCard env={me.env} error={me.error} now={now} />
      <Upcoming
        env={upcoming.env}
        error={upcoming.error}
        me={me.env?.data ?? null}
        now={now}
        onChanged={() => Promise.all([me.reload(), upcoming.reload()])}
      />
      <div className="wide">
        <SearchBox />
      </div>
      {/* The map lives on its own page: it asks 42 every 30 seconds, so it only runs when someone opens it. */}
      <section className="card wide map-entry">
        <div>
          <b>Cluster map</b>
          <div className="muted">Who is at which seat right now, floor by floor.</div>
        </div>
        <Link className="button primary" href="/map">
          Open cluster map
        </Link>
      </section>
      {me.env && <ProjectsCard groups={me.env.data.projectGroups} />}
    </div>
  );
}
