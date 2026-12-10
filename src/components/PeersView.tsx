"use client";

import Link from "next/link";
import { minutesAgo } from "@/lib/time";
import type { PeerGroup } from "@/lib/types";
import { Avatar } from "./Avatar";
import { CardStatus } from "./CardStatus";
import { useNow, usePolling } from "./usePolling";

const ONE_HOUR = 3_600_000;

/** One block per project: its name and how many cadets are on it, then their photos, each linking to the profile. */
export function PeerGroups({ groups }: { groups: PeerGroup[] }) {
  if (!groups.length) return <p className="muted">Nobody is on a project right now.</p>;
  return (
    <>
      {groups.map((g) => (
        <section key={g.project} className="card peer-group">
          <h2>
            {g.project} <span className="muted">{g.cadets.length}</span>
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
  return (
    <main className="stack peers-page">
      <div>
        <h1>Find Peers</h1>
        {peers.env && <p className="muted">Who is on what, updated {minutesAgo(peers.env.fetchedAt, now)}m ago.</p>}
      </div>
      <CardStatus env={peers.env} error={peers.error} now={now} />
      {peers.env && <PeerGroups groups={peers.env.data} />}
    </main>
  );
}
