"use client";

import type { Me, Occupant, UpcomingItem } from "@/lib/types";
import { ClusterMap } from "./ClusterMap";
import { MeCard } from "./MeCard";
import { SearchBox } from "./SearchBox";
import { Upcoming } from "./Upcoming";
import { useNow, usePolling } from "./usePolling";

const THIRTY_SECONDS = 30_000;
const TEN_MINUTES = 600_000;

/** The first view: my status, upcoming events, student search, and the live cluster map. */
export function Dashboard() {
  const me = usePolling<Me>("/api/me", TEN_MINUTES);
  const upcoming = usePolling<UpcomingItem[]>("/api/upcoming", TEN_MINUTES);
  const locations = usePolling<Occupant[]>("/api/locations", THIRTY_SECONDS);
  const now = useNow(1000);

  return (
    <div className="grid">
      <MeCard env={me.env} error={me.error} now={now} />
      <Upcoming
        env={upcoming.env}
        error={upcoming.error}
        me={me.env?.data ?? null}
        now={now}
        onChanged={() => {
          me.reload();
          upcoming.reload();
        }}
      />
      <div className="wide">
        <SearchBox />
      </div>
      <div className="wide">
        <ClusterMap env={locations.env} error={locations.error} me={me.env ? { login: me.env.data.login, host: me.env.data.host } : null} now={now} />
      </div>
    </div>
  );
}
