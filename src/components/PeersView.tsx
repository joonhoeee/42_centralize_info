"use client";

import Link from "next/link";
import { useState } from "react";
import { minutesAgo } from "@/lib/time";
import type { PeerGroup } from "@/lib/types";
import { filterPeers } from "@/lib/view";
import { Avatar } from "./Avatar";
import { CardStatus } from "./CardStatus";
import { ProjectName } from "./ProjectName";
import { useNow, usePolling } from "./usePolling";

const ONE_HOUR = 3_600_000;

/**
 * One block per project: its name (linking to the project's intra page) and how many cadets are on it, then their photos, each linking to the profile.
 * `query` is the login filter the groups were narrowed by, if any, so an empty list can say why.
 */
export function PeerGroups({ groups, query = "" }: { groups: PeerGroup[]; query?: string }) {
  if (!groups.length) {
    const q = query.trim();
    return <p className="muted">{q ? `No cadet’s login contains “${q}”.` : "Nobody is on a project right now."}</p>;
  }
  return (
    <>
      {groups.map((g) => (
        <section key={g.project} className="card peer-group">
          <h2>
            <ProjectName name={g.project} slug={g.slug} /> <span className="muted">{g.cadets.length}</span>
          </h2>
          <ul className="peer-list">
            {g.cadets.map((c) => (
              <li key={c.login}>
                <Link href={`/u/${c.login}`} title={c.login} aria-label={c.login}>
                  <Avatar photo={c.photo} login={c.login} size={44} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/** Every active 42KL cadet, grouped by the project they are on now. 42 is asked at most once an hour. */
export function PeersView() {
  const peers = usePolling<PeerGroup[]>("/api/peers", ONE_HOUR);
  const now = useNow(60_000);
  const [query, setQuery] = useState("");
  return (
    <main className="stack peers-page">
      <div>
        <h1>Find Peers</h1>
        {peers.env && <p className="muted">Who is on what, updated {minutesAgo(peers.env.fetchedAt, now)}m ago.</p>}
      </div>
      <div className="search peers-search">
        <label htmlFor="peers-filter" className="sr-only">
          Filter peers by login
        </label>
        <input id="peers-filter" type="search" placeholder="Filter by login" autoComplete="off" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <CardStatus env={peers.env} error={peers.error} now={now} />
      {peers.env && <PeerGroups groups={filterPeers(peers.env.data, query)} query={query} />}
    </main>
  );
}
