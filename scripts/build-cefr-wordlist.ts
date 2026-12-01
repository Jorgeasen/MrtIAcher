// Converts the CEFR-J Vocabulary Profile v1.5 (Tono Lab, TUFS; free for commercial use with
// citation) into the compact scripts/data/cefrj-wordlist.json used by checkCefrLevel.
// Run once (or when the list is updated): pnpm exec tsx scripts/build-cefr-wordlist.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchVerified } from './lib/download.ts';
import { buildWordLevels } from './lib/cefrWordlist.ts';

const root = join(import.meta.dirname, '..');
const csv = join(root, 'tools', 'dl', 'cefrj-vocabulary-profile-1.5.csv');

await fetchVerified({
  url: 'https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/d4e45b75b38f27b30dfc5c44d8c571aec7e7092f/cefrj-vocabulary-profile-1.5.csv',
  sha256: 'b0dd3c635f1c9a4fdf1490c7e5b7c48e8bbe55b652ad0c9860a95f98e10ae498',
  dest: csv,
});
const levels = buildWordLevels(readFileSync(csv, 'utf8'));
writeFileSync(
  join(root, 'scripts', 'data', 'cefrj-wordlist.json'),
  `${JSON.stringify(levels, null, 2)}\n`,
);
console.log(
  Object.entries(levels)
    .map(([k, v]) => `${k}: ${v.split(' ').length}`)
    .join('  '),
);
