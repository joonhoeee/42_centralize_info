"use client";

import { clustersOf, rowsOf, viewBoxOf } from "@/lib/floorplan";
import { FLOORS, countByFloor, unmapped } from "@/lib/layout";
import type { ApiError, Envelope, Floor, Occupant, Seat } from "@/lib/types";
import { freeSeats, seatsWithOccupants, tileHue } from "@/lib/view";
import { CardStatus } from "./CardStatus";

type Props = {
  env: Envelope<Occupant[]> | null;
  error: ApiError["error"] | null;
  /** The signed-in person, so their own seat can be ringed. Null until their status has loaded. */
  me: { login: string; host: string | null } | null;
  now: number;
};

function SeatShape({ floor, seat, occupants, mine }: { floor: Floor; seat: Seat; occupants: Occupant[]; mine: boolean }) {
  const { w, h } = floor.seat;
  // A tilted seat turns around its own centre.
  const cx = seat.x + w / 2;
  const cy = seat.y + h / 2;
  const transform = seat.rotate ? `rotate(${seat.rotate} ${cx} ${cy})` : undefined;
  const box = { x: seat.x, y: seat.y, width: w, height: h, rx: w * 0.22 };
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
        {/* The initials sit under the photo, so a photo that fails to load still shows who it is. */}
        <text className="seat-initials" x={cx} y={cy} dominantBaseline="central">
          {first.login.slice(0, 2)}
        </text>
        {first.photo && (
          <image x={seat.x} y={seat.y} width={w} height={h} href={first.photo} preserveAspectRatio="xMidYMid slice" clipPath={`url(#seat-clip-${floor.id})`} />
        )}
        {mine && <rect {...box} className="seat-mine" />}
      </a>
    </g>
  );
}

export function ClusterMap({ env, error, me, now }: Props) {
  const occupants = env?.data ?? [];
  const counts = countByFloor(occupants);
  const offMap = unmapped(occupants);
  const secondsAgo = env ? Math.max(0, Math.round((now - env.fetchedAt) / 1000)) : 0;

  return (
    <section className="card map">
      {env && !env.stale && (
        <div className="muted map-head">{`${occupants.length} in clusters now · updated ${secondsAgo}s ago`}</div>
      )}
      <div className="floors">
        {FLOORS.map((floor) => {
          const people = counts[floor.id];
          const free = freeSeats(floor, occupants);
          const total = floor.seats.length;
          return (
            <section key={floor.id} className="floor-card">
              <h2 className="floor-name">
                {floor.name}{" "}
                <span className="floor-counts muted" title={`${total} seats, ${total - free} taken`}>{`${people} here, ${free} free`}</span>
              </h2>
              <svg viewBox={viewBoxOf(floor).join(" ")} className="floor" role="img" aria-label={`Cluster map, ${floor.name}`}>
                <defs>
                  <clipPath id={`seat-clip-${floor.id}`} clipPathUnits="objectBoundingBox">
                    <rect width="1" height="1" rx="0.22" ry={0.22 * (floor.seat.w / floor.seat.h)} />
                  </clipPath>
                </defs>
                {clustersOf(floor).map(({ name, box }) => (
                  <g key={name} data-cluster={name}>
                    <rect {...box} rx={18} className="room" />
                    <path className="room-tab" d={`M${box.x + 22} ${box.y + 1}v-26a10 10 0 0 1 10-10h64a10 10 0 0 1 10 10v26`} />
                    <text className="room-number" x={box.x + 64} y={box.y - 6}>
                      {name}
                    </text>
                  </g>
                ))}
                {rowsOf(floor).map((row) => (
                  <rect key={row.cluster + row.name} {...row.box} rx={8} className="desk" transform={row.rotate ? `rotate(${row.rotate})` : undefined} />
                ))}
                {seatsWithOccupants(floor, occupants).map(({ seat, occupants: here }) => (
                  <SeatShape key={seat.host} floor={floor} seat={seat} occupants={here} mine={!!me && here.some((o) => o.login === me.login)} />
                ))}
                {rowsOf(floor).map((row) => (
                  <g key={row.cluster + row.name} className="row-tag" transform={row.rotate ? `rotate(${row.rotate})` : undefined}>
                    <rect x={row.box.x} y={row.box.y + row.box.height - 2} width={34} height={17} rx={5} />
                    <text x={row.box.x + 17} y={row.box.y + row.box.height + 7} dominantBaseline="central">
                      {row.name}
                    </text>
                  </g>
                ))}
              </svg>
            </section>
          );
        })}
      </div>
      {offMap.length > 0 && (
        <p className="muted">
          Not on map: {offMap.map((o) => `${o.login} @ ${o.host}`).join(", ")}
        </p>
      )}
      <p className="muted credit">
        <a href="https://locatepeer.vercel.app/">Seat positions from locatepeer.vercel.app</a>
      </p>
      <CardStatus env={env} error={error} now={now} />
    </section>
  );
}
