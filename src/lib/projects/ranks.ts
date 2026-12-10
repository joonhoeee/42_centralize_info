// The 42cursus Common Core by rank, as 42 KL runs it. 42's API has no ranks, so this short map is kept by hand:
// it only says which rank a project is in and which projects are "pick one". Names, team sizes and hours come
// from the API. Slugs checked against the live API on 2026-12-10. A project 42 adds that is not here shows in
// the page's "Other" row until it is added.

/** One slot in a rank: a single project, or a pick-one group when there is more than one slug. */
export type RankEntry = { slugs: string[] };
export type Rank = { rank: number; entries: RankEntry[] };

/** 42cursus, the Common Core. */
export const CURSUS_42 = 21;

const one = (slug: string): RankEntry => ({ slugs: [slug] });
const pick = (...slugs: string[]): RankEntry => ({ slugs });

export const RANKS: Rank[] = [
  { rank: 0, entries: [one("42cursus-libft")] },
  { rank: 1, entries: [one("42cursus-ft_printf"), one("42cursus-get_next_line"), one("born2beroot")] },
  {
    rank: 2,
    entries: [one("42cursus-push_swap"), pick("pipex", "minitalk"), pick("so_long", "42cursus-fdf", "42cursus-fract-ol"), one("exam-rank-02")],
  },
  { rank: 3, entries: [one("42cursus-philosophers"), one("42cursus-minishell"), one("exam-rank-03")] },
  {
    rank: 4,
    entries: [
      one("netpractice"),
      pick("cub3d", "minirt"),
      ...["00", "01", "02", "03", "04"].map((n) => one(`cpp-module-${n}`)),
      one("exam-rank-04"),
    ],
  },
  {
    rank: 5,
    entries: [one("inception"), pick("webserv", "ft_irc"), ...["05", "06", "07", "08", "09"].map((n) => one(`cpp-module-${n}`)), one("exam-rank-05")],
  },
  { rank: 6, entries: [one("ft_transcendence"), one("exam-rank-06")] },
];
