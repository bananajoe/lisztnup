import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import QRCode from 'qrcode';
import { additions, germanTitle, normalName } from './card-titles.mjs';

const [, , output, catalogPath] = process.argv;
if (!output || !catalogPath) throw new Error('Usage: npm run print:cards -- <output folder> <upstream catalog JSON>');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const source = read(new URL('../src/deck.json', import.meta.url));
const catalog = read(catalogPath);
const byGid = new Map(catalog.works.map((work) => [work.gid, work]));
const composers = new Map(catalog.composers.map(({ gid, name }) => [gid, name]));
const appIndex = Object.fromEntries(source.cards.filter((card) => card.year).map(({ code, deezerIds }) => [code, deezerIds]));
const workCodes = new Map(source.cards.map(({ workGid, code }) => [code, workGid]));
function codeFor(gid) {
  assert.match(gid, /^[0-9a-f]{8}$/);
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Number.parseInt(gid, 16).toString(32).padStart(7, '0').split('')
    .map((digit) => alphabet[Number.parseInt(digit, 32)]).join('');
}

const newCards = Object.entries(additions).map(([gid, german]) => {
  const work = byGid.get(gid);
  assert.ok(work, `Unknown work ${gid}`);
  const year = work.end_year ?? work.begin_year;
  const composer = composers.get(work.composer_gid ?? work.composer);
  const part = work.parts.filter((part) => part.deezer.length).sort((a, b) => b.score - a.score)[0];
  assert.ok(year && composer && part, `Incomplete work ${gid}`);
  const code = codeFor(gid);
  assert.ok(!workCodes.has(code) || workCodes.get(code) === gid, `Duplicate code ${code}`);
  const deezerIds = [...new Set(part.deezer)];
  if (!appIndex[code]) appIndex[code] = deezerIds;
  return { code, composer, year, work: german };
});
const newCodes = new Set(newCards.map(({ code }) => code));
const existing = source.cards.filter(({ year, code }) => year && !newCodes.has(code))
  .map(({ composer, work, year, code }) => ({ code, composer, year, work: germanTitle(work, composer) }));
const age = (year) => year < 1750 ? 0 : year < 1820 ? 1 : year < 1900 ? 2 : 3;
const quotas = [53, 94, 227, 106];
const selected = quotas.flatMap((goal, era) => {
  const planned = newCards.filter(({ year }) => age(year) === era);
  const group = existing.filter(({ year }) => age(year) === era);
  // Round-robin across composers, keeping the upstream preference order within each composer.
  const buckets = [...Map.groupBy(group, ({ composer }) => composer).values()];
  while (planned.length < goal) {
    const next = buckets.flatMap((bucket) => bucket.length ? [bucket.shift()] : []);
    assert.ok(next.length, `Not enough works for era ${era}`);
    planned.push(...next.slice(0, goal - planned.length));
  }
  return planned;
});
const exampleGroups = [newCards.filter(({ year }) => year < 1750), newCards.filter(({ year }) => year >= 1900)];
const examples = [
  ...exampleGroups[0].filter(({ composer }, i, group) => group.findIndex((x) => x.composer === composer) === i).slice(0, 4),
  existing.find(({ work }) => work.startsWith('Die Zauberflöte')),
  newCards.find(({ composer }) => composer === 'Schumann, Clara'),
  ...exampleGroups[1].filter(({ year }) => year >= 1970).slice(-4),
  ...exampleGroups[1].filter(({ year }) => year < 1970).slice(0, 2),
];
assert.equal(examples.length, 12);
const exampleCodes = new Set(examples.map(({ code }) => code));
assert.ok(examples.every(({ code }) => selected.some((card) => card.code === code)));
const rest = selected.filter(({ code }) => !exampleCodes.has(code));
// Shuffle consistently so a printed stack does not group answers by date or composer.
const deck = [...examples, ...rest.sort((a, b) => a.code.localeCompare(b.code, 'en'))];
assert.equal(deck.length, 480);
assert.equal(new Set(deck.map(({ code }) => code)).size, deck.length);
assert.ok(deck.every(({ code }) => appIndex[code]?.length));

const escape = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const paper = '#fffaef';
const art = `<svg class="ribbons" viewBox="0 0 100 100" aria-hidden="true"><g fill="none">
<path d="M-12 89Q21 92 72 13T125-6" stroke="#f7b629" stroke-width="5"/>
<path d="M-12 99Q35 97 72 40T119 7" stroke="#e96428" stroke-width="4"/>
<path d="M-8 108Q33 106 64 84T117 37" stroke="#19839a" stroke-width="4"/>
<path d="M5 16h18m-18 2h18m-18 2h18m-18 2h18m-18 2h18" stroke="#103956" stroke-opacity=".26" stroke-width=".35"/>
</g></svg>`;
const strands = [
  ['#f7b629', 2.4, 43],
  ['#e96428', 1.8, 46],
  ['#19839a', 2.1, 49.5],
];

function backArt(firstCode) {
  const sweeps = strands.flatMap(([color, width, angle]) => {
    const seed = `${firstCode}:${color}`;
    const offset = createHash('sha256').update(seed).digest()[0] % 82;
    // At 35 degrees or steeper, 82 mm spacing gives each trimmed card all three colors.
    return Array.from({ length: 8 }, (_, i) => {
      const noise = createHash('sha256').update(`${seed}:${i}`).digest();
      const slope = Math.tan((angle + noise[0] / 255 - 0.5) * Math.PI / 180);
      const phase = noise[1] / 255 * 2 * Math.PI;
      const frequency = 2 * Math.PI / (125 + noise[2] % 50);
      const bend = 0.21;
      const base = (i - 1) * 82 + offset;
      const y = (x) => base - slope * x + bend / frequency * Math.sin(frequency * x + phase);
      const tangent = (x) => -slope + bend * Math.cos(frequency * x + phase);
      const parts = Array.from({ length: 8 }, (_, j) => {
        const x = j * 25;
        const end = x + 25;
        const run = 25 / 3;
        return `C${(x + run).toFixed(2)} ${(y(x) + run * tangent(x)).toFixed(2)} ${(end - run).toFixed(2)} ${(y(end) - run * tangent(end)).toFixed(2)} ${end} ${y(end).toFixed(2)}`;
      });
      return `<path d="M0 ${y(0).toFixed(2)} ${parts.join(' ')}" stroke="${color}" stroke-width="${width}"/>`;
    });
  });
  return `<svg class="sheet-art" viewBox="0 0 190 250" aria-hidden="true" fill="none">${sweeps.join('')}</svg>`;
}

async function print(cards, filename) {
  const pages = [];
  for (let start = 0; start < cards.length; start += 12) {
    const batch = cards.slice(start, start + 12);
    const fronts = await Promise.all(batch.map(async ({ code }) => {
      const qr = await QRCode.toString(`LUP1:${code}`, {
        type: 'svg', errorCorrectionLevel: 'M', margin: 4, color: { light: paper }
      });
      return `<article class="front">${art}<div class="qr">${qr}</div><b>${code}</b></article>`;
    }));
    const backs = Array.from({ length: 12 }, (_, slot) => {
      const frontSlot = Math.floor(slot / 3) * 3 + 2 - slot % 3;
      const card = batch[frontSlot];
      if (!card) return '<div></div>';
      const { year, composer, work } = card;
      const size = work.length > 85 ? 'long' : work.length > 58 ? 'medium' : '';
      return `<article class="back"><b>${escape(normalName(composer))}</b><strong>${year}</strong><div class="title ${size}">${escape(work)}</div></article>`;
    });
    pages.push(`<section><div class="bleed" aria-hidden="true"></div>${fronts.join('')}</section><section><div class="bleed" aria-hidden="true">${backArt(batch[0].code)}</div>${backs.join('')}</section>`);
  }
  writeFileSync(join(output, filename), `<!doctype html><html lang="de"><meta charset="utf-8"><title>Hör mal wer da donnert · Spielkarten</title><style>
@page{size:A4 portrait;margin:0}*{box-sizing:border-box}body{margin:0;color:#103956;font:10pt Arial,sans-serif;print-color-adjust:exact;-webkit-print-color-adjust:exact}
section{position:relative;isolation:isolate;padding:28.5mm 15mm;display:grid;grid-template-columns:repeat(3,60mm);grid-template-rows:repeat(4,60mm);height:297mm;break-after:page}
.bleed{position:absolute;z-index:-1;inset:23.5mm 10mm;background:${paper}}
.sheet-art{display:block;width:100%;height:100%;opacity:.32}
section:last-child{break-after:auto}article{isolation:isolate;position:relative;overflow:hidden;width:60mm;height:60mm;text-align:center;padding:4mm 5mm}
.ribbons{position:absolute;inset:0;width:100%;height:100%;z-index:-1;opacity:.30}
.front{outline:.22mm solid #103956;outline-offset:-.22mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.4mm}
.qr svg{display:block;width:34mm;height:34mm}.front b{font-size:10pt;letter-spacing:.13em}
.back{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto minmax(0,1fr);gap:2mm}
.back b{align-self:end;font-size:11pt;line-height:1.15}
.back strong{font:bold 34pt/1 Georgia,serif;color:#a63512}
.title{align-self:start;font:12pt/1.16 Georgia,serif;overflow-wrap:anywhere}.title.medium{font-size:10.5pt}.title.long{font-size:9.5pt}
</style><body>${pages.join('')}</body></html>`);
}
mkdirSync(output, { recursive: true });
await print(examples, 'hoer-mal-wer-da-donnert-beispielkarten.html');
await print(deck, 'hoer-mal-wer-da-donnert-480-karten.html');
writeFileSync(join(output, 'cards-print.json'), JSON.stringify(deck.map(({ composer, ...card }) => ({ ...card, composer: normalName(composer) })), null, 2) + '\n');
writeFileSync(join(output, 'card-preview-index.json'), JSON.stringify(appIndex, null, 2) + '\n');
writeFileSync(join(output, 'example-codes.json'), JSON.stringify(examples.map(({ code }) => code), null, 2) + '\n');
console.log(`${deck.length} cards, ${new Set(deck.map(({ composer }) => composer)).size} composers, ${Math.min(...deck.map(({ year }) => year))}–${Math.max(...deck.map(({ year }) => year))}`);
