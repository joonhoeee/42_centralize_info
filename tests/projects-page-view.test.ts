import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProjectPanel, RoadmapView } from "@/components/ProjectsView";
import type { Roadmap, RoadmapProject } from "@/lib/projects/roadmap";

const now = new Date("2026-12-10T00:00:00Z");
const p = (slug: string, state: RoadmapProject["state"], extra: Partial<RoadmapProject> = {}): RoadmapProject => ({
  id: slug.length,
  slug,
  name: slug,
  state,
  mark: null,
  markedAt: null,
  since: null,
  retriable: false,
  retriableAt: null,
  teamMax: 1,
  estimatedHours: 70,
  intraUrl: `https://projects.intra.42.fr/projects/${slug}`,
  ...extra,
});
const roadmap: Roadmap = {
  cursusId: 21,
  cursusName: "42cursus",
  ended: false,
  level: 4.21,
  blackholedAt: null,
  currentRank: 2,
  passed: 6,
  total: 22,
  ranks: [
    { rank: 0, unlocked: true, entries: [{ group: false, projects: [p("libft", "passed", { mark: 125 })] }] },
    { rank: 1, unlocked: true, entries: [{ group: false, projects: [p("gnl", "failed", { mark: 42 })] }] },
    {
      rank: 2,
      unlocked: true,
      entries: [
        { group: false, projects: [p("push_swap", "in_progress")] },
        { group: true, projects: [p("pipex", "available"), p("minitalk", "available")] },
      ],
    },
    { rank: 3, unlocked: false, entries: [{ group: false, projects: [p("philo", "locked")] }] },
  ],
  other: [],
};
const view = (props: Parameters<typeof RoadmapView>[0]) => renderToStaticMarkup(createElement(RoadmapView, props));
const panel = (project: RoadmapProject, rank = 2, blackholedAt: string | null = null) =>
  renderToStaticMarkup(createElement(ProjectPanel, { project, rank, blackholedAt, now }));

test("header shows cursus, level, current rank and progress", () => {
  const out = view({ roadmap, others: [] });
  for (const text of ["42cursus", "level 4.21", "Rank 02", "6 of 22 projects passed"]) expect(out).toContain(text);
});

test("one row per rank, current rank marked, locked ranks marked", () => {
  const out = view({ roadmap, others: [] });
  for (const label of ["Rank 00", "Rank 01", "Rank 02", "Rank 03"]) expect(out).toContain(label);
  expect(out.match(/data-current/g)).toHaveLength(1);
  expect(out.match(/data-locked/g)).toHaveLength(1);
});

test("each chip has its state as data and as screen-reader text", () => {
  const out = view({ roadmap, others: [] });
  expect(out).toContain('data-state="passed"');
  expect(out).toContain('<span class="sr-only">passed</span>');
  expect(out).toContain('<span class="sr-only">not yet</span>');
});

test("each state has its own visible marker, so state never rests on colour alone", () => {
  const states = ["passed", "failed", "in_progress", "waiting_for_defense", "available", "locked"] as const;
  const marks = states.map((s) => {
    const out = view({ roadmap: { ...roadmap, ranks: [{ rank: 0, unlocked: true, entries: [{ group: false, projects: [p("x", s)] }] }] }, others: [] });
    return /<span class="pj-mark" aria-hidden="true">([^<]+)<\/span>/.exec(out)?.[1];
  });
  expect(marks).toEqual(["✓", "✗", "●", "◷", "+", "–"]);
});

test("a pick-one group renders its chips inside one group element", () => {
  const out = view({ roadmap, others: [] });
  expect(out.match(/data-group/g)).toHaveLength(1);
  expect(out).toMatch(/data-group[^>]*>.*pipex.*minitalk/);
});

test("the Other row appears only when there are other projects", () => {
  expect(view({ roadmap, others: [] })).not.toContain(">Other<");
  expect(view({ roadmap: { ...roadmap, other: [p("libasm", "available")] }, others: [] })).toContain(">Other<");
});

test("locked panel says what unlocks it and has no actions", () => {
  const out = panel(p("philo", "locked"), 3);
  expect(out).toContain("Opens when you finish Rank 02");
  expect(out).not.toMatch(/<a |<button/);
});

test("when the cursus has ended, locked panels say so instead of naming a rank", () => {
  const out = renderToStaticMarkup(createElement(ProjectPanel, { project: p("printf", "locked"), rank: 1, blackholedAt: null, now, ended: true }));
  expect(out).toContain("Your 42cursus has ended");
  expect(out).not.toContain("Opens when");
});

test("panels link to intra in a new tab", () => {
  for (const state of ["available", "in_progress", "failed", "passed"] as const) {
    const out = panel(p("libft", state));
    expect(out).toContain('href="https://projects.intra.42.fr/projects/libft"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain("Open on intra ↗");
  }
});

test("available shows team size and hours; failed shows the mark and the retry date", () => {
  expect(panel(p("libft", "available"))).toContain("Solo · about 70 hours");
  expect(panel(p("cub3d", "available", { teamMax: 2 }))).toContain("Teams of up to 2");
  const failed = panel(p("gnl", "failed", { mark: 42, retriableAt: "2026-12-12T00:00:00Z" }));
  expect(failed).toContain("Mark 42");
  expect(failed).toContain("Retry from 12 Dec");
  expect(panel(p("gnl", "failed", { mark: 42, retriable: true }))).toContain("You can retry now");
});

test("no 42cursus: plain list per cursus; nothing at all: a message", () => {
  const out = view({ roadmap: null, others: [{ cursusId: 9, cursusName: "C Piscine", projects: [p("c-00", "passed")] }] });
  expect(out).toContain("C Piscine");
  expect(out).toContain('data-state="passed"');
  expect(out).not.toContain("Rank 0");
  expect(view({ roadmap: null, others: [] })).toContain("You&#x27;re not in a cursus with projects yet.");
});

test("in progress shows days to blackhole when 42 gives a date", () => {
  expect(panel(p("push_swap", "in_progress"), 2, "2026-12-19T00:00:00Z")).toContain("9 days to blackhole");
});

test("waiting for defense says so and links to intra", () => {
  const out = panel(p("pipex", "waiting_for_defense"));
  expect(out).toContain("Waiting for defenses");
  expect(out).toContain("Open on intra ↗");
});

test("an exam points to the dashboard's exam sign-up instead of registering here", () => {
  const out = panel(p("exam-rank-02", "available"));
  expect(out).toContain('href="/"');
  expect(out).toContain("Register in Upcoming on the Dashboard");
});
