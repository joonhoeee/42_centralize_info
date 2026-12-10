import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PeerGroups } from "@/components/PeersView";
import { filterPeers } from "@/lib/view";
import type { PeerGroup } from "@/lib/types";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) => createElement("a", { href, ...rest }, children as never),
}));

const draw = (groups: PeerGroup[]) => renderToStaticMarkup(createElement(PeerGroups, { groups }));
const minishell: PeerGroup = { project: "minishell", slug: "42cursus-minishell", cadets: [{ login: "alice", photo: "/api/photo?src=x" }, { login: "bob", photo: null }] };

test("each project is a heading with its count, and each cadet links to their profile", () => {
  const out = draw([minishell]);
  expect(out).toContain(
    '<a class="project-link" href="https://projects.intra.42.fr/projects/42cursus-minishell" target="_blank" rel="noreferrer">minishell</a> <span class="muted">2</span>',
  );
  expect(out.indexOf('href="/u/alice"')).toBeGreaterThan(-1);
  expect(out.indexOf('href="/u/bob"')).toBeGreaterThan(out.indexOf('href="/u/alice"'));
  expect(out).toContain('aria-label="alice"');
});

test("a cadet without a photo gets the initials tile", () => {
  const out = draw([minishell]);
  expect(out).toContain('class="avatar initials"');
  expect(out).toContain("BO");
});

test("no groups → the empty message", () => {
  expect(draw([])).toContain("Nobody is on a project right now.");
});

const groups: PeerGroup[] = [
  { project: "cub3d", cadets: [{ login: "bob", photo: null }, { login: "jchuah", photo: null }] },
  { project: "minishell", cadets: [{ login: "alice", photo: null }, { login: "jbrown", photo: null }] },
];

test("filterPeers keeps cadets whose login contains the text, ignoring case and spaces, and drops emptied projects", () => {
  expect(filterPeers(groups, " J ")).toEqual([
    { project: "cub3d", cadets: [{ login: "jchuah", photo: null }] },
    { project: "minishell", cadets: [{ login: "jbrown", photo: null }] },
  ]);
  expect(filterPeers(groups, "ali")).toEqual([{ project: "minishell", cadets: [{ login: "alice", photo: null }] }]);
});

test("filterPeers with no text gives every group back", () => {
  expect(filterPeers(groups, "  ")).toBe(groups);
});

test("a filter that matches nobody says so", () => {
  expect(renderToStaticMarkup(createElement(PeerGroups, { groups: [], query: "zzz" }))).toContain("No cadet’s login contains “zzz”.");
});

test("a project with no slug is a plain heading, with no intra link", () => {
  const out = draw([{ ...minishell, slug: undefined }]);
  expect(out).toContain('minishell <span class="muted">2</span>');
  expect(out).not.toContain("projects.intra");
});
