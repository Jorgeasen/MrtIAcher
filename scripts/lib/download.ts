import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Download {
  url: string;
  /** SHA-256 hex pinned in the repo. A mismatch aborts the setup. */
  sha256: string;
  dest: string;
}

export const sha256OfFile = (path: string): string =>
  createHash('sha256').update(readFileSync(path)).digest('hex');

/** Throws unless `url` is https: downloads are only trusted over TLS plus the pinned checksum. */
export function assertHttps(url: string): void {
  if (new URL(url).protocol !== 'https:') throw new Error(`refusing non-https download: ${url}`);
}

/** Downloads `item` unless `dest` already exists with the pinned checksum. */
export async function fetchVerified(item: Download): Promise<void> {
  if (existsSync(item.dest) && sha256OfFile(item.dest) === item.sha256) {
    console.log(`ok (cached)  ${item.dest}`);
    return;
  }
  assertHttps(item.url);
  console.log(`downloading  ${item.url}`);
  const response = await fetch(item.url);
  if (!response.ok) throw new Error(`${item.url}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== item.sha256) {
    throw new Error(`${item.url}: SHA-256 mismatch (expected ${item.sha256}, got ${actual})`);
  }
  mkdirSync(dirname(item.dest), { recursive: true });
  writeFileSync(item.dest, bytes);
  console.log(`ok           ${item.dest}`);
}
