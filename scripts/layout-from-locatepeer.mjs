// Builds src/data/cluster-layout.json from a saved copy of https://locatepeer.vercel.app/.
// Usage: node scripts/layout-from-locatepeer.mjs <saved-page.html> <dir-with-its-floor-svgs> > src/data/cluster-layout.json
// The floor SVGs are only read for their size (the space seat positions are given in); the app does not use them.
import { readFileSync } from "node:fs";

const IDS = ["GF", "1F", "2F", "3F"];
const EXPECTED_SEATS = [32, 55, 29, 33];
const round = (n) => Math.round(n * 10) / 10;
// Seats that locatepeer (and intra) draw in each other's place. Each pair trades positions.
// Checked by a student who sits there.
const SWAPPED = [["u81z08s03", "u81z08s04"]];

const page = readFileSync(process.argv[2], "utf8");
const chunks = page.split('<div class="floor"').slice(1);
if (chunks.length !== 4) throw new Error(`expected 4 floors, found ${chunks.length}`);

const floors = chunks.map((chunk, i) => {
  const name = chunk.match(/<h1>([^<]*)/)[1].trim();
  const file = chunk.match(/<img src="[^"]*\/([^"/]*)"/)[1];
  const svg = readFileSync(`${process.argv[3]}/${file}`, "utf8");
  const [width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).slice(1).map(Number);
  const seats = [...chunk.matchAll(/<span style="position:absolute;([^"]*)"><div title="([^"]*)" style="([^"]*)"/g)].map(([, style, title, innerStyle]) => {
    const left = Number(style.match(/left:([\d.]+)%/)[1]);
    const top = Number(style.match(/top:([\d.]+)%/)[1]);
    const rotate = innerStyle.match(/transform:rotate\((-?[\d.]+)deg\)/);
    const seat = { host: title.replace(/^u81z09/, "u81z10"), x: round((left * width) / 100), y: round((top * height) / 100) };
    if (rotate) seat.rotate = Number(rotate[1]);
    return seat;
  });
  if (seats.length !== EXPECTED_SEATS[i]) throw new Error(`${name}: expected ${EXPECTED_SEATS[i]} seats, found ${seats.length}`);
  return { id: IDS[i], name, width, height, seat: { w: round(width * 0.0342), h: round(height * 0.06) }, seats };
});

const allSeats = floors.flatMap((f) => f.seats);
for (const [a, b] of SWAPPED) {
  const first = allSeats.find((s) => s.host === a);
  const second = allSeats.find((s) => s.host === b);
  if (!first || !second) throw new Error(`cannot swap ${a} and ${b}: seat not found`);
  [first.host, second.host] = [second.host, first.host];
}

console.log(JSON.stringify({ floors }, null, 2));
