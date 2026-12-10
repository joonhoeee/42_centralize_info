"use client";

import type { Me, UpcomingItem } from "@/lib/types";
import { CardStatus } from "./CardStatus";
import { LogtimeCard } from "./LogtimeCard";
import { StatusStrip } from "./PaceCard";
import { ProjectsCard } from "./ProjectsCard";
import { SkillsRadar } from "./SkillsRadar";
import { Upcoming } from "./Upcoming";
import { useNow, usePolling } from "./usePolling";

const TEN_MINUTES = 600_000;

/** The first view: me and my milestone deadline across the top, then upcoming events beside logtime and skills, then projects. */
export function Dashboard() {
  const me = usePolling<Me>("/api/me", TEN_MINUTES);
  const upcoming = usePolling<UpcomingItem[]>("/api/upcoming", TEN_MINUTES);
  const now = useNow(1000);

  return (
    <div className="dash">
      <StatusStrip person={me.env?.data ?? null} editable now={now}>
        <CardStatus env={me.env} error={me.error} now={now} />
      </StatusStrip>
      <div className="dash-cols">
        <Upcoming
          env={upcoming.env}
          error={upcoming.error}
          me={me.env?.data ?? null}
          now={now}
          onChanged={() => Promise.all([me.reload(), upcoming.reload()])}
        />
        <div className="dash-side">
          <LogtimeCard now={now} />
          {me.env && (
            <section className="card">
              <h2>Skills</h2>
              <SkillsRadar skills={me.env.data.skills} />
            </section>
          )}
        </div>
      </div>
      {me.env && <ProjectsCard groups={me.env.data.projectGroups} login={me.env.data.login} />}
    </div>
  );
}
