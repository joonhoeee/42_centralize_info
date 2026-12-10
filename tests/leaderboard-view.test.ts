import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BoardTable } from "@/components/LeaderboardView";
import type { Board } from "@/app/api/leaderboard/route";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) => createElement("a", { href }, children as never),
}));

const draw = (board: Board) => renderToStaticMarkup(createElement(BoardTable, { board }));
const entry = (rank: number, login: string, label: string, extra = {}) => ({ rank, login, label, hard: false, mine: false, ...extra });

/** The podium's spots, in list order: medal, rank text, login, score, and whether it is marked as yours. */
const podium = (out: string) =>
  [...(out.match(/<ol class="podium"[^>]*>(.*?)<\/ol>/)?.[1] ?? "").matchAll(/<li class="podium-spot" ([^>]*)>(.*?)<\/li>/g)].map(([, attrs, inner]) => ({
    medal: attrs.match(/data-medal="(\w+)"/)?.[1],
    rank: inner.match(/<span class="podium-plinth"><span class="sr-only">Rank <\/span>(\d+)<\/span>/)?.[1],
    login: inner.match(/<a href="\/u\/(\w+)">/)?.[1],
    score: inner.match(/<span class="podium-score">([^<]+)<\/span>/)?.[1],
    mine: attrs.includes('data-mine="true"') && inner.includes('<span class="podium-you">you</span>'),
  }));

test("the top three stand on the podium in rank order, each with a medal, the rank and the score", () => {
  const out = draw({ game: "wordle", puzzle: 1000, today: 1000, title: "Puzzle #1000", entries: [entry(1, "bob", "2/6"), entry(2, "carol", "3/6"), entry(3, "dave", "4/6")] });
  expect(podium(out)).toEqual([
    { medal: "gold", rank: "1", login: "bob", score: "2/6", mine: false },
    { medal: "silver", rank: "2", login: "carol", score: "3/6", mine: false },
    { medal: "bronze", rank: "3", login: "dave", score: "4/6", mine: false },
  ]);
  expect(out).toContain('<ol class="podium" aria-label="Top three">');
  expect(out).not.toContain('<ol class="board"'); // nobody past third, so no list below
});

test("your own spot on the podium is marked as you, and only yours", () => {
  const out = draw({ game: "wordle", puzzle: 1000, today: 1000, title: "Puzzle #1000", entries: [entry(1, "bob", "2/6", { hard: true }), entry(2, "alice", "4/6", { mine: true })] });
  expect(podium(out).map((p) => p.mine)).toEqual([false, true]);
  expect(out.match(/podium-you/g)).toHaveLength(1);
  expect(out).toContain('<span class="podium-more"><span class="tag">hard</span></span>');
});

test("fourth place and below are rows under the podium: rank, the login linking to the profile, and the score", () => {
  const out = draw({
    game: "wordle", puzzle: 1000, today: 1000, title: "Puzzle #1000",
    entries: [entry(1, "bob", "2/6"), entry(2, "carol", "3/6"), entry(3, "dave", "4/6"), entry(4, "alice", "5/6", { mine: true, hard: true }), entry(5, "erin", "6/6")],
  });
  expect(podium(out).map((p) => p.login)).toEqual(["bob", "carol", "dave"]);
  expect(out).toContain('<ol class="board" aria-label="Everyone else">');
  expect(out).toContain('<li class="board-mine"><span class="board-rank">4</span><a href="/u/alice">alice</a><span class="sr-only">(you)</span><span class="tag">hard</span><span class="board-score">5/6</span></li>');
  expect(out).toContain('<li><span class="board-rank">5</span><a href="/u/erin">erin</a><span class="board-score">6/6</span></li>');
  expect(out.match(/board-mine/g)).toHaveLength(1);
});

test("a tie shares the rank and the medal", () => {
  const out = draw({ game: "wordle", puzzle: 1000, today: 1000, title: "Puzzle #1000", entries: [entry(1, "bob", "2/6"), entry(1, "carol", "2/6"), entry(3, "dave", "4/6")] });
  expect(podium(out).map((p) => `${p.medal} ${p.rank} ${p.login}`)).toEqual(["gold 1 bob", "gold 1 carol", "bronze 3 dave"]);
});

test("an empty board says so, in words that fit the day", () => {
  expect(draw({ game: "wordle", puzzle: 1000, today: 1000, title: "Puzzle #1000", entries: [] })).toContain("Nobody has posted today yet.");
  expect(draw({ game: "wordle", puzzle: 990, today: 1000, title: "Puzzle #990", entries: [] })).toContain("Nobody posted for this puzzle.");
  expect(draw({ game: "krillion", puzzle: null, today: null, title: null, entries: [] })).toContain("Nobody has posted a score for this game yet.");
});

test("42 Stack's empty board speaks of weeks, not days", () => {
  expect(draw({ game: "stack", puzzle: 2970, today: 2970, title: "Week of 7 Dec", entries: [] })).toContain("Nobody has played this week yet.");
  expect(draw({ game: "stack", puzzle: 2969, today: 2970, title: "Week of 30 Nov", entries: [] })).toContain("Nobody played that week.");
});

test("chess: an empty ratings board says so, and has no earlier / later buttons", () => {
  const out = draw({ game: "chess", puzzle: null, today: null, title: "Ratings", entries: [] });
  expect(out).toContain("Nobody has played a rated game yet.");
  expect(out).not.toContain("Earlier");
});
