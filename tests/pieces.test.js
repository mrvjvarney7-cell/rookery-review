import { test, assert, assertEqual } from './harness.js';
import { PIECE_SETS, DEFAULT_SET, pieceUrl } from '../js/look/pieces.js';

test('pieces: URLs, with unknown sets falling back to the default', () => {
  assertEqual(pieceUrl('wN', 'merida'), 'pieces/merida/wN.svg');
  assertEqual(pieceUrl('bq', 'nope'), `pieces/${DEFAULT_SET}/bQ.svg`);
});

test('pieces: credits.html credits every set as PIECE_SETS does, and every set is served', async () => {
  const html = await (await fetch(new URL('../credits.html', import.meta.url), { cache: 'reload' })).text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const rows = new Map([...doc.querySelectorAll('tbody tr')].map((tr) => {
    const cells = [...tr.cells].map((td) => td.textContent.trim());
    return [cells[1], { author: cells[2], license: cells[3] }];
  }));
  for (const [key, set] of Object.entries(PIECE_SETS)) {
    const row = rows.get(set.name);
    assert(row, `credits.html has no row for ${set.name}`);
    assertEqual(row.author, set.author, `${set.name} author`);
    assertEqual(row.license, set.license, `${set.name} licence`);
    const r = await fetch(new URL(`../${pieceUrl('wK', key)}`, import.meta.url), { method: 'HEAD' });
    assert(r.ok, `${key}: HTTP ${r.status}`);
  }
}, { timeout: 30000 });
