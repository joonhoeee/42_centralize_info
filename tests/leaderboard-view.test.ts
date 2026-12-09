import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BoardTable } from "@/components/LeaderboardView";
import type { Board } from "@/app/api/leaderboard/route";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) => createElement("a", { href }, children as never),
}));

const draw = (board: Board) => renderToStaticMarkup(createElement(BoardTable, { board }));
const entry = (rank: number, login: string, label: string, extra = {}) => ({ rank, login, label, hard: false, mine: false, ...extra });

test("each row: rank, the login linking to that student's profile, and the score", () => {
  const out = draw({ game: "wordle", puzzle: 1000, today: 1000, title: "Puzzle #1000", entries: [entry(1, "bob", "2/6", { hard: true }), entry(2, "alice", "4/6", { mine: true })] });
  expect(out).toContain('<span class="board-rank">1</span><a href="/u/bob">bob</a><span class="tag">hard</span><span class="board-score">2/6</span>');
  expect(out).toContain('<li class="board-mine"><span class="board-rank">2</span><a href="/u/alice">alice</a><span class="board-score">4/6</span>');
  expect(out.match(/board-mine/g)).toHaveLength(1);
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
