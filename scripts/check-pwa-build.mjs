// Verifies that `vite build` produced an installable PWA in dist/.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const content = fileURLToPath(new URL('../content/', import.meta.url));
const path = (name) => join(dist, name);
const errors = [];

for (const file of ['manifest.webmanifest', 'sw.js']) {
  if (!existsSync(path(file))) errors.push(`dist/${file} is missing`);
}

if (existsSync(path('manifest.webmanifest'))) {
  const manifest = JSON.parse(readFileSync(path('manifest.webmanifest'), 'utf8'));
  if (manifest.start_url !== '/MrtIAcher/') {
    errors.push(`start_url must be "/MrtIAcher/", got ${JSON.stringify(manifest.start_url)}`);
  }
  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  if (!icons.some((icon) => String(icon.sizes).split(' ').includes('512x512'))) {
    errors.push('manifest has no 512x512 icon');
  }
}

// ---- Content on demand: task and deck bodies stay out of the entry chunk, and every chunk
// (content included) is precached so a task never opened before still opens offline.
const assetsDir = path('assets');
const jsAssets = existsSync(assetsDir)
  ? readdirSync(assetsDir).filter((name) => name.endsWith('.js'))
  : [];
const html = existsSync(path('index.html')) ? readFileSync(path('index.html'), 'utf8') : '';
const entryName = /<script[^>]*type="module"[^>]*src="[^"]*assets\/([^"]+\.js)"/.exec(html)?.[1];
if (!entryName) errors.push('dist/index.html has no entry script in assets/');

/** A run of 6+ plain words from the longest text of a JSON file: it survives bundling verbatim. */
function sentinel(file) {
  const texts = [];
  const walk = (value) => {
    if (typeof value === 'string') texts.push(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(JSON.parse(readFileSync(file, 'utf8')));
  for (const text of texts.sort((a, b) => b.length - a.length)) {
    const words = text.split(' ');
    for (let i = 0; i + 6 <= words.length; i++) {
      const run = words.slice(i, i + 6);
      if (run.every((w) => /^[A-Za-z]+$/.test(w))) return run.join(' ');
    }
  }
  return undefined;
}

const firstJson = (dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith('.json'))
        .sort()
        .map((name) => join(dir, name))[0]
    : undefined;

const sw = existsSync(path('sw.js')) ? readFileSync(path('sw.js'), 'utf8') : '';
const precached = new Set([...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]));

if (entryName && jsAssets.length > 0) {
  const entry = readFileSync(join(assetsDir, entryName), 'utf8');
  for (const dir of [join(content, 'b1', 'reading'), join(content, 'b1', 'vocabulary')]) {
    const file = firstJson(dir);
    const phrase = file && sentinel(file);
    if (!phrase) {
      errors.push(`no sentinel phrase found in ${dir}`);
      continue;
    }
    if (entry.includes(phrase)) {
      errors.push(
        `the entry chunk ${entryName} contains "${phrase}" (${file}): content must load on demand`,
      );
    }
    const holder = jsAssets.find((name) =>
      readFileSync(join(assetsDir, name), 'utf8').includes(phrase),
    );
    if (!holder) errors.push(`no chunk contains "${phrase}" (${file})`);
  }
  for (const name of jsAssets) {
    if (!precached.has(`assets/${name}`)) {
      errors.push(`assets/${name} is not precached by the service worker`);
    }
  }
}

if (errors.length > 0) {
  console.error('PWA check FAILED:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log('PWA check passed');
