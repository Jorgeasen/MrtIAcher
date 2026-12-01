// Verifies that `vite build` produced an installable PWA in dist/.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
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

if (errors.length > 0) {
  console.error('PWA check FAILED:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log('PWA check passed');
