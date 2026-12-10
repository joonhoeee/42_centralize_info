// The quick links on the left of the dashboard. To add or remove one, change this list: one line each.
export type QuickLink = { label: string; href: string; group: "main" | "games" };

export const QUICK_LINKS: QuickLink[] = [
  { label: "Intra", href: "https://profile.intra.42.fr/", group: "main" },
  { label: "Wordle", href: "https://www.nytimes.com/games/wordle/index.html", group: "games" },
  { label: "Krillion", href: "https://krillion.io/", group: "games" },
  { label: "Contexto", href: "https://contexto.me/en/", group: "games" },
  { label: "Connections", href: "https://www.nytimes.com/games/connections", group: "games" },
  { label: "Poopdle", href: "https://www.poopdle.games/", group: "games" },
];
