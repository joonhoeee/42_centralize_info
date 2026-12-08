// Builds src/data/cluster-layout.json from a saved copy of https://locatepeer.vercel.app/.
// Usage: node scripts/layout-from-locatepeer.mjs <saved-page.html> > src/data/cluster-layout.json
import { readFileSync } from "node:fs";

const IDS = ["GF", "1F", "2F", "3F"];
const EXPECTED_SEATS = [32, 55, 29, 33];
const round = (n) => Math.round(n * 10) / 10;

const page = readFileSync(process.argv[2], "utf8");
const chunks = page.split('<div class="floor"').slice(1);
if (chunks.length !== 4) throw new Error(`expected 4 floors, found ${chunks.length}`);

const floors = chunks.map((chunk, i) => {
  const name = chunk.match(/<h1>([^<]*)/)[1].trim();
  const image = chunk.match(/<img src="([^"]*)"/)[1].replace("/assets/", "/floors/");
  // The drawing's size comes from the copy kept in public/floors.
  const svg = readFileSync(new URL(`../public${image}`, import.meta.url), "utf8");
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
  return { id: IDS[i], name, image, width, height, seat: { w: round(width * 0.0342), h: round(height * 0.06) }, seats };
});

console.log(JSON.stringify({ floors }, null, 2));
