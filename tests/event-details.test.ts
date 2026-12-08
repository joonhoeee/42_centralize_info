import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EventDetails } from "@/components/EventDetails";
import type { UpcomingItem } from "@/lib/types";

const event: UpcomingItem = { kind: "event", id: 46174, name: "2026 Wrapped Townhall", location: "42KL Lobby", beginAt: "2026-12-11T09:45:00.000Z", endAt: "2026-12-11T11:00:00.000Z", subscribers: 69, maxPeople: null, description: "Join us!\n\nBring <b>snacks</b> & friends.", eventKind: "conference", projects: [] };
const exam: UpcomingItem = { kind: "exam", id: 32944, name: "Cadet Ranking Exam", location: "181-GF", beginAt: "2026-12-10T06:30:00.000Z", endAt: "2026-12-10T09:30:00.000Z", subscribers: 0, maxPeople: null, description: null, eventKind: null, projects: ["Exam Rank 02", "Exam Rank 03"] };
const html = (props: Partial<Parameters<typeof EventDetails>[0]>) => renderToStaticMarkup(createElement(EventDetails, { item: event, registered: false, onClose: () => {}, ...props }));

test("nothing is rendered when no item is open", () => {
  expect(html({ item: null })).toBe("");
});

test("an event shows its name, time range, place, people, type and description", () => {
  const out = html({});
  expect(out).toContain("<dialog");
  expect(out).toContain("2026 Wrapped Townhall");
  expect(out).toContain("Fri 11 Dec, 17:45 – 19:00 (1 h 15 min)");
  expect(out).toContain("42KL Lobby");
  expect(out).toContain("69 registered · no limit");
  expect(out).toContain("Conference");
  expect(out).toContain('href="https://profile.intra.42.fr/events/46174"');
  expect(out).toContain('target="_blank"');
});

test("the description is shown as written, not run as HTML", () => {
  const out = html({});
  expect(out).toContain("Bring &lt;b&gt;snacks&lt;/b&gt; &amp; friends.");
  expect(out).not.toContain("<b>snacks</b>");
});

test("an exam lists its projects and has no intra link or description block", () => {
  const out = html({ item: exam });
  expect(out).toContain("Projects: Exam Rank 02, Exam Rank 03");
  expect(out).toContain("Thu 10 Dec, 14:30 – 17:30 (3 h)");
  expect(out).not.toContain("profile.intra.42.fr/events");
  expect(out).not.toContain('class="details-text"');
});

test("blocks with nothing to say are left out", () => {
  const out = html({ item: { ...event, description: null, eventKind: "event", location: null } });
  expect(out).not.toContain('class="details-text"');
  expect(out).not.toContain("Projects:");
  expect(out).not.toContain("Conference");
});

test("registered mark, the passed-in actions and an error all appear", () => {
  const out = html({ registered: true, error: "42 refused this action.", actions: createElement("button", null, "Unregister") });
  expect(out).toContain("✓ Registered");
  expect(out).toContain("<button>Unregister</button>");
  expect(out).toContain("42 refused this action.");
  expect(html({})).not.toContain("✓ Registered");
});

test("it can be closed with a labelled button", () => {
  expect(html({})).toContain('aria-label="Close"');
});

import { Upcoming } from "@/components/Upcoming";

test("in the list, an item's name is a plain button and the pop-up starts closed", () => {
  const me = { registeredEventIds: [], registeredExamIds: [] } as unknown as Parameters<typeof Upcoming>[0]["me"];
  const out = renderToStaticMarkup(
    createElement(Upcoming, { env: { data: [event, exam], fetchedAt: 0, stale: false }, error: null, me, now: Date.parse("2026-12-08T02:00:00.000Z"), onChanged: async () => {} }),
  );
  expect(out).toContain('<button type="button" class="event-name" title="Show details">2026 Wrapped Townhall</button>');
  expect(out).toContain('<button type="button" class="event-name" title="Show details">Cadet Ranking Exam</button>');
  expect(out.match(/>Register</g)).toHaveLength(2);
  expect(out).not.toContain("<dialog");
});
