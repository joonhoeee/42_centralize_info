import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AgendaMore } from "@/components/Upcoming";
import type { UpcomingItem } from "@/lib/types";

const base: UpcomingItem = {
  kind: "event", id: 7, name: "Born2beroot talk", location: null, beginAt: "2026-12-11T06:00:00.000Z", endAt: "2026-12-11T07:00:00.000Z",
  subscribers: 3, maxPeople: 20, description: null, eventKind: null, projects: [],
};
const render = (item: UpcomingItem) => renderToStaticMarkup(createElement(AgendaMore, { item, onOpen: () => {} }));

test("the folded part holds the kind of event, 42's description, and the way to the full pop-up", () => {
  const out = render({ ...base, eventKind: "meet_up", description: "  Bring a laptop.\nPizza after.  " });
  expect(out).toContain('class="agenda-more"');
  expect(out).toContain('<span class="agenda-type">Meet up</span>');
  expect(out).toContain('<p class="agenda-desc">Bring a laptop.\nPizza after.</p>');
  expect(out).toContain("Show all details");
});

test("with nothing more to say there is nothing to unfold", () => {
  expect(render(base)).toBe("");
  expect(render({ ...base, description: "   " })).toBe("");
});
