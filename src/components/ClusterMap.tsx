"use client";
/* eslint-disable @next/next/no-img-element */

import { useRef, useState, type FocusEvent, type MouseEvent } from "react";
import { FLOOR_VIEWBOX, clusterLabels, rowsOf, shapesOf } from "@/lib/floorplan";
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

type Hover = { floor: string; host: string; people: Occupant[]; x: number; y: number };
type ShowCard = (host: string, people: Occupant[], target: Element) => void;

/** The card a taken seat shows on hover or focus: the photo when 42 lets the browser load it, else the initials. */
export function SeatCard({ people, host, x, y }: { people: Occupant[]; host: string; x: number; y: number }) {
  const [broken, setBroken] = useState(false);
  const first = people[0];
  return (
    <div className="seat-card" style={{ left: x, top: y }} role="tooltip">
      {first.photo && !broken ? (
        <img className="seat-card-photo" src={first.photo} alt="" onError={() => setBroken(true)} />
      ) : (
        <span className="seat-card-photo seat-card-initials" style={{ background: `hsl(${tileHue(first.login)} 45% 42%)` }}>
          {first.login.slice(0, 2)}
        </span>
      )}
      <span className="seat-card-text">
        {people.map((p) => (
          <b key={p.login}>{p.login}</b>
        ))}
        <span className="muted">{host}</span>
      </span>
    </div>
  );
}

function SeatShape({ floor, seat, occupants, mine, onShow, onHide }: { floor: Floor; seat: Seat; occupants: Occupant[]; mine: boolean; onShow: ShowCard; onHide: () => void }) {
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
      <a
        href={`/u/${first.login}`}
        onMouseEnter={(e: MouseEvent) => onShow(seat.host, occupants, e.currentTarget)}
        onFocus={(e: FocusEvent) => onShow(seat.host, occupants, e.currentTarget)}
        onMouseLeave={onHide}
        onBlur={onHide}
      >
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

/** The floor itself: open space, side rooms (hatched), stairs (treads), toilets and walls. */
function Building({ floor }: { floor: Floor }) {
  const b = shapesOf(floor);
  return (
    <g aria-hidden="true">
      {b.floor.map((d, i) => (
        <path key={i} className="floor-area" d={d} />
      ))}
      {b.rooms.map((d, i) => (
        <path key={i} className="side-room" d={d} fill={`url(#hatch-${floor.id})`} />
      ))}
      {b.stairs.map((s, i) => (
        <path key={i} className="stair" d={s.d} fill={`url(#treads-${floor.id})`} />
      ))}
      {b.toilets.map((t, i) => (
        <g key={i}>
          <path className="toilet" d={t.d} />
          <text className="toilet-label" x={t.cx} y={t.cy} dominantBaseline="central">
            WC
          </text>
        </g>
      ))}
      {b.walls.map((d, i) => (
        <path key={i} className="wall" d={d} />
      ))}
      {b.labels.map((l) => (
        <text key={l.text} className="place-label" x={l.x} y={l.y}>
          {l.text}
        </text>
      ))}
    </g>
  );
}

export function ClusterMap({ env, error, me, now }: Props) {
  const occupants = env?.data ?? [];
  const counts = countByFloor(occupants);
  const offMap = unmapped(occupants);
  const secondsAgo = env ? Math.max(0, Math.round((now - env.fetchedAt) / 1000)) : 0;
  const [hover, setHover] = useState<Hover | null>(null);
  const cards = useRef(new Map<string, HTMLElement>());
  const show = (floorId: string) => (host: string, people: Occupant[], target: Element) => {
    const card = cards.current.get(floorId);
    if (!card) return;
    const seat = target.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    setHover({ floor: floorId, host, people, x: seat.left + seat.width / 2 - box.left, y: seat.top - box.top });
  };
  const hide = () => setHover(null);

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
            <section
              key={floor.id}
              className="floor-card"
              ref={(el) => {
                if (el) cards.current.set(floor.id, el);
              }}
            >
              <h2 className="floor-name">
                {floor.name}{" "}
                <span className="floor-counts muted" title={`${total} seats, ${total - free} taken`}>{`${people} here, ${free} free`}</span>
              </h2>
              <svg viewBox={FLOOR_VIEWBOX.join(" ")} className="floor" role="img" aria-label={`Cluster map, ${floor.name}`}>
                <defs>
                  <clipPath id={`seat-clip-${floor.id}`} clipPathUnits="objectBoundingBox">
                    <rect width="1" height="1" rx="0.22" ry={0.22 * (floor.seat.w / floor.seat.h)} />
                  </clipPath>
                  <pattern id={`hatch-${floor.id}`} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line className="hatch" x1="0" y1="0" x2="0" y2="12" />
                  </pattern>
                  <pattern id={`treads-${floor.id}`} width="12" height="9" patternUnits="userSpaceOnUse">
                    <line className="tread" x1="0" y1="0.5" x2="12" y2="0.5" />
                  </pattern>
                </defs>
                <Building floor={floor} />
                {clusterLabels(floor).map((c) => (
                  <text key={c.name} className="cluster-label" x={c.x} y={-12}>
                    {c.name}
                  </text>
                ))}
                {rowsOf(floor).map((row) => (
                  <rect key={row.cluster + row.name} {...row.box} rx={8} className="desk" transform={row.rotate ? `rotate(${row.rotate})` : undefined} />
                ))}
                {seatsWithOccupants(floor, occupants).map(({ seat, occupants: here }) => (
                  <SeatShape
                    key={seat.host}
                    floor={floor}
                    seat={seat}
                    occupants={here}
                    mine={!!me && here.some((o) => o.login === me.login)}
                    onShow={show(floor.id)}
                    onHide={hide}
                  />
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
              {hover?.floor === floor.id && <SeatCard people={hover.people} host={hover.host} x={hover.x} y={hover.y} />}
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
