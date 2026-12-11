// Builds public/chess/openings.json from the Lichess opening list (CC0, github.com/lichess-org/chess-openings).
// Usage: download a.tsv … e.tsv from that repository into a folder, then
//   node scripts/build-openings.mjs <that folder>
// The output maps a position (the first four FEN fields, as chess.js writes them) to "ECO Name", and every
// position partway along a named line to "" (still book, but with no name of its own).
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { Chess } from "chess.js";

const dir = process.argv[2];
if (!dir) throw new Error("Pass the folder holding the .tsv files.");

const out = {};
for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsv")).sort()) {
  for (const line of readFileSync(join(dir, file), "utf8").split("\n").slice(1)) {
    const [eco, name, pgn] = line.split("\t");
    if (!pgn) continue;
    const full = new Chess();
    full.loadPgn(pgn);
    const chess = new Chess();
    for (const san of full.history()) {
      chess.move(san);
      const key = chess.fen().split(" ").slice(0, 4).join(" ");
      out[key] ??= "";
    }
    const key = chess.fen().split(" ").slice(0, 4).join(" ");
    // Several lines can reach one position; keep the first name (the list is ordered by ECO code).
    if (!out[key]) out[key] = `${eco} ${name}`;
  }
}
mkdirSync("public/chess", { recursive: true });
writeFileSync("public/chess/openings.json", JSON.stringify(out));
console.log(`${Object.keys(out).length} positions`);
