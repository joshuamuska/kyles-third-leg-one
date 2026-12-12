// Copies the hand-entered 2021-2025 standings (const S in ../index.html) into src/data/history.json.
// That history is final, so this only needs running if index.html's S table is ever corrected.
// Run from mobile/: node scripts/sync-history.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const m = html.match(/const S = (\[[\s\S]*?\n\])/);
if (!m) throw new Error('Could not find "const S = [" in index.html');
const rows = Function(`return ${m[1]}`)();
const out = rows.map(([year, id, team, w, l, place, po]) => ({ year, id, team, w, l, place, po: !!po }));
writeFileSync(new URL('../src/data/history.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(`Wrote ${out.length} rows`);
