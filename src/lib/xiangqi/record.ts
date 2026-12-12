// A Chinese chess game written out to copy, and read back when pasted. Written PGN-style with WXF moves:
//   [Game "Chinese Chess"] [Red "alice"] [Black "bob"] [Result "1-0"]  1. C2.5 H8+7 2. H2+3 R9.8 …
// Read back: WXF (also with N/B for horse/elephant and = for .), this site's own moves (h3e3, b10c8), and ICCS
// (h2-e2, ranks 0–9). Headers, move numbers, results and {comments} are skipped.
import type { Side } from "../chess/settings";
import { wxf, wxfLine } from "./notation";
import { Game, moveUci } from "./rules";

export type XqResult = "1-0" | "0-1" | "1/2-1/2" | "*";
export const xqResult = (winner: Side | null | undefined): XqResult => (winner === undefined ? "*" : winner === null ? "1/2-1/2" : winner === "w" ? "1-0" : "0-1");

const pad = (n: number) => String(n).padStart(2, "0");

export function toRecord(moves: string[], h: { event: string; red: string; black: string; result: XqResult; date?: Date }): string {
  const g = new Game(undefined, moves);
  const notes = wxfLine(g.positions, g.moves);
  const d = h.date ?? new Date();
  const head = [
    ["Game", "Chinese Chess"],
    ["Event", h.event],
    ["Site", "42KL Dashboard"],
    ["Date", `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`],
    ["Red", h.red],
    ["Black", h.black],
    ["Result", h.result],
    ["Format", "WXF"],
  ]
    .map(([k, v]) => `[${k} "${v.replace(/"/g, "'")}"]`)
    .join("\n");
  const body: string[] = [];
  for (let i = 0; i < notes.length; i += 2) body.push(`${i / 2 + 1}. ${notes[i]}${notes[i + 1] ? " " + notes[i + 1] : ""}`);
  body.push(h.result);
  return `${head}\n\n${body.join(" ")}\n`;
}

export type ParsedXq = { ok: true; moves: string[]; red: string; black: string } | { ok: false; error: string };

/** WXF as written by different sites, made comparable: upper case, N→H, B→E, G→K, = and - kept apart from +. */
function normalWxf(t: string): string {
  return t
    .toUpperCase()
    .replace(/^N/, "H")
    .replace(/^B/, "E")
    .replace(/^G/, "K")
    .replace(/=/g, ".");
}

export function parseRecord(text: string): ParsedXq {
  const header = (k: string) => new RegExp(`\\[${k}\\s+"([^"]*)"\\]`, "i").exec(text)?.[1];
  const red = header("Red") ?? header("White") ?? "Red";
  const black = header("Black") ?? "Black";
  const fen = header("FEN");
  if (fen) return { ok: false, error: "Games from a set-up position can't be read yet; paste a game from the start." };
  const body = text
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/;[^\n]*/g, " ");
  const tokens = body
    .split(/\s+/)
    .map((t) => t.replace(/^\d+\.+/, "").replace(/[!?]+$/, ""))
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*|\d+\.*)$/.test(t));
  if (!tokens.length) return { ok: false, error: "There are no moves in that." };
  const game = new Game();
  const moves: string[] = [];
  for (const [i, t] of tokens.entries()) {
    const legal = game.legal();
    let uci: string | null = null;
    const iccs = /^([a-i])([0-9])-?([a-i])([0-9])$/i.exec(t);
    const own = /^([a-i](?:10|[1-9]))([a-i](?:10|[1-9]))$/i.exec(t);
    if (own && !t.includes("-") && legal.some((m) => moveUci(m) === t.toLowerCase())) uci = t.toLowerCase();
    else if (iccs && t.includes("-")) uci = `${iccs[1]}${Number(iccs[2]) + 1}${iccs[3]}${Number(iccs[4]) + 1}`.toLowerCase();
    else {
      const want = normalWxf(t);
      const found = legal.filter((m) => wxf(game.position, m) === want);
      if (found.length === 1) uci = moveUci(found[0]);
    }
    try {
      if (!uci) throw new Error();
      game.play(uci);
    } catch {
      return { ok: false, error: `Move ${Math.floor(i / 2) + 1}${i % 2 ? " for Black" : ""} ("${t}") isn't a legal move here.` };
    }
    moves.push(uci);
  }
  return { ok: true, moves, red, black };
}
