import { afterEach, expect, it, vi } from 'vitest';
import type { TaskContent } from '../../content/taskContent';
import { unavailableRecordings } from './sectionHelpers';

const task = (id: string): TaskContent =>
  ({
    id,
    stimulus: { kind: 'audio', audio: `content-audio/b1/${id}.opus`, scriptHash: 'f'.repeat(64) },
  }) as unknown as TaskContent;

afterEach(() => vi.unstubAllGlobals());

it('checks recordings with a plain GET (no HEAD, no Range) so the service worker caches them', async () => {
  const fetchMock = vi.fn(() => Promise.resolve({ ok: true, status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  expect(await unavailableRecordings([task('a')])).toEqual([]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit | undefined];
  expect(url).toContain('content-audio/b1/a.opus?v=ffffffff');
  expect(init?.method ?? 'GET').toBe('GET');
  expect(new Headers(init?.headers).has('Range')).toBe(false);
});

it('reports a recording that answers an error status or cannot be reached', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      url.includes('bad')
        ? Promise.resolve({ ok: false, status: 404 })
        : url.includes('down')
          ? Promise.reject(new TypeError('offline'))
          : Promise.resolve({ ok: true, status: 200 }),
    ),
  );
  const missing = await unavailableRecordings([task('good'), task('bad'), task('down')]);
  expect(missing.map((t) => t.id)).toEqual(['bad', 'down']);
});
