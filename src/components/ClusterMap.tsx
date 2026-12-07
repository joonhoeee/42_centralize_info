"use client";

import { useEffect, useState } from "react";
import { FLOORS, countByFloor, unmapped } from "@/lib/layout";
import type { ApiError, Envelope, FloorId, Occupant, Seat } from "@/lib/types";
import { defaultFloor, seatsWithOccupants, tileHue } from "@/lib/view";
import { CardStatus } from "./CardStatus";

type Props = {
  env: Envelope<Occupant[]> | null;
  error: ApiError["error"] | null;
  /** The signed-in person, so their own seat can be ringed. Null until their status has loaded. */
  me: { login: string; host: string | null } | null;
  now: number;
};

const SEAT_W = 16;
const SEAT_H = 20;

function SeatShape({ seat, occupants, mine }: { seat: Seat; occupants: Occupant[]; mine: boolean }) {
  const transform = seat.rotate ? `rotate(${seat.rotate.join(" ")})` : undefined;
  const box = { x: seat.x, y: seat.y, width: SEAT_W, height: SEAT_H };
  const first = occupants[0];
  if (!first) {
    return (
      <g transform={transform}>
        <rect {...box} className="seat" />
      </g>
    );
  }
  return (
    <g transform={transform}>
      <a href={`/u/${first.login}`}>
        <title>{occupants.map((o) => o.login).join(", ") + ` · ${seat.host}`}</title>
        <rect {...box} className="seat taken" style={{ fill: `hsl(${tileHue(first.login)} 45% 42%)` }} />
        {first.photo ? (
          <image {...box} href={first.photo} preserveAspectRatio="xMidYMid slice" />
        ) : (
          <text x={seat.x + SEAT_W / 2} y={seat.y + SEAT_H / 2 + 2} className="seat-initials">
            {first.login.slice(0, 2)}
          </text>
        )}
        {mine && <rect {...box} className="seat-mine" />}
      </a>
    </g>
  );
}

export function ClusterMap({ env, error, me, now }: Props) {
  // Open on the floor where the signed-in person sits, once we know it. After that the tab is theirs to choose.
  const [picked, setPicked] = useState<FloorId | null>(null);
  const meLoaded = me !== null;
  const myHost = me?.host ?? null;
  useEffect(() => {
    if (meLoaded) setPicked((current) => current ?? defaultFloor(myHost));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on first load, later polls must not move the tab
  }, [meLoaded]);

  const occupants = env?.data ?? [];
  const counts = countByFloor(occupants);
  const offMap = unmapped(occupants);
  const floor = FLOORS.find((f) => f.id === (picked ?? "GF")) ?? FLOORS[0];
  const secondsAgo = env ? Math.max(0, Math.round((now - env.fetchedAt) / 1000)) : 0;

  return (
    <section className="card map">
      <div className="map-head">
        <div className="tabs" role="tablist">
          {FLOORS.map((f) => (
            <button key={f.id} role="tab" aria-selected={f.id === floor.id} className={f.id === floor.id ? "tab on" : "tab"} onClick={() => setPicked(f.id)}>
              {f.id} · {counts[f.id]}
            </button>
          ))}
        </div>
        {env && !env.stale && (
          <div className="muted">
            {occupants.length} in clusters now · updated {secondsAgo}s ago
          </div>
        )}
      </div>
      <svg viewBox="0 0 500 300" className="floor" role="img" aria-label={`Cluster map, floor ${floor.id}`}>
        {floor.walls.map(([x, y, w, h], i) => (
          <rect key={`w${i}`} x={x} y={y} width={w} height={h} className="wall" />
        ))}
        {floor.labels.map(([text, x, y], i) => (
          <text key={`l${i}`} x={x} y={y} className="room">
            {text}
          </text>
        ))}
        {seatsWithOccupants(floor, occupants).map(({ seat, occupants: here }) => (
          <SeatShape key={seat.host} seat={seat} occupants={here} mine={!!me && here.some((o) => o.login === me.login)} />
        ))}
      </svg>
      {offMap.length > 0 && (
        <p className="muted">
          Not on map: {offMap.map((o) => `${o.login} @ ${o.host}`).join(", ")}
        </p>
      )}
      <CardStatus env={env} error={error} now={now} />
    </section>
  );
}
