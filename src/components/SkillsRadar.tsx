"use client";

import { useState } from "react";
import { radarMax, radarPoints, shortSkillName } from "@/lib/view";

const RADIUS = 78;

/** The signed-in student's skills as a radar: one spoke per skill, the filled shape is their levels. */
export function SkillsRadar({ skills: given }: { skills: { name: string; level: number }[] }) {
  const [active, setActive] = useState<string | null>(null);
  // By name, so each skill keeps its place whoever is shown.
  const skills = [...given].sort((a, b) => a.name.localeCompare(b.name));

  if (skills.length === 0) return <p className="muted radar-note">No skills yet</p>;
  // Fewer than three skills cannot make a shape, so list them.
  if (skills.length < 3) {
    return (
      <p className="muted radar-note">
        {skills.map((s) => `${s.name} ${s.level.toFixed(2)}`).join(" · ")}
      </p>
    );
  }

  const max = radarMax(skills);
  const points = radarPoints(skills, RADIUS);
  const ring = (level: number) => points.map((p) => `${(p.axisX * level) / max},${(p.axisY * level) / max}`).join(" ");
  const shown = points.find((p) => p.name === active);

  return (
    <div className="radar">
      <svg viewBox="-170 -104 340 208" role="img" aria-label={"Skills: " + skills.map((s) => `${s.name} ${s.level.toFixed(2)}`).join(", ")}>
        {Array.from({ length: max }, (_, i) => (
          <polygon key={i} points={ring(i + 1)} className="radar-ring" />
        ))}
        {points.map((p) => (
          <line key={p.name} x1={0} y1={0} x2={p.axisX} y2={p.axisY} className="radar-ring" />
        ))}
        <polygon points={points.map((p) => `${p.x},${p.y}`).join(" ")} className="radar-shape" />
        {points.map((p) => (
          <g
            key={p.name}
            className={p.name === active ? "radar-skill on" : "radar-skill"}
            onMouseEnter={() => setActive(p.name)}
            onMouseLeave={() => setActive(null)}
            onClick={() => setActive(p.name)}
          >
            <title>{`${p.name} ${p.level.toFixed(2)}`}</title>
            {/* A wide invisible spoke, so the whole direction is easy to hover or tap. */}
            <line x1={0} y1={0} x2={p.labelX} y2={p.labelY} className="radar-hit" />
            <circle cx={p.x} cy={p.y} r={3} className="radar-dot" />
            <text x={p.labelX} y={p.labelY} textAnchor={p.anchor} dominantBaseline="middle" className="radar-label">
              {shortSkillName(p.name)}
            </text>
          </g>
        ))}
      </svg>
      <p className="muted radar-note">
        {shown ? (
          <>
            {shown.name} <b>{shown.level.toFixed(2)}</b>
          </>
        ) : (
          `Skills · outer ring is level ${max}`
        )}
      </p>
    </div>
  );
}
