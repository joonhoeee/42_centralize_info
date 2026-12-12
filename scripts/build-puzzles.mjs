// Builds src/lib/chess/data/puzzles.json from the Lichess puzzle database (CC0, database.lichess.org).
// Rows are in random order, so a slice is a fair sample; stream one without downloading the whole file:
//   curl -sL https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc | head -n 400001 > sample.csv
//   node scripts/build-puzzles.mjs sample.csv
// Keeps well-liked, much-played puzzles, the same number in each 100-point rating band from 400 to 2800.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { Chess } from "chess.js";

const file = process.argv[2];
if (!file) throw new Error("Pass the decompressed puzzle CSV.");
const PER_BAND = 140;
const LOW = 400;
const HIGH = 2800;

const bands = new Map();
for (const line of readFileSync(file, "utf8").split("\n").slice(1)) {
  const [id, fen, moves, rating, deviation, popularity, plays, themes] = line.split(",");
  if (!themes) continue;
  const r = Number(rating);
  if (r < LOW || r >= HIGH || Number(deviation) > 90 || Number(popularity) < 85 || Number(plays) < 500) continue;
  const band = Math.floor(r / 100);
  const list = bands.get(band) ?? [];
  if (list.length >= PER_BAND) continue;
  // Check the whole line is legal before keeping it.
  const chess = new Chess(fen);
  const uci = moves.split(" ");
  try {
    for (const m of uci) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  } catch {
    continue;
  }
  list.push({ id, fen, moves: uci, rating: r, themes: themes.split(" ") });
  bands.set(band, list);
}
const out = [...bands.keys()].sort((a, b) => a - b).flatMap((b) => bands.get(b));
mkdirSync("src/lib/chess/data", { recursive: true });
writeFileSync("src/lib/chess/data/puzzles.json", JSON.stringify(out));
console.log(`${out.length} puzzles in ${bands.size} bands`);
