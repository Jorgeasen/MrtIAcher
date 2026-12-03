import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { fixtureFiles } from '../../test/fixtures/content';
import { renderApp } from '../../test/renderApp';
import { sharedAudio } from '../listening/sharedAudio';
import { ListeningSection } from './ListeningSection';
import { resolveSectionTasks, type SectionTask } from './sectionHelpers';
import { lookupOf } from '../../test/taskLookup';

// The fixture recordings are 4 s long; use 20 s ones so offsets inside a listening are testable.
const files = structuredClone(fixtureFiles) as Record<
  string,
  { stimulus?: { durationSeconds?: number } }
>;
for (const [path, task] of Object.entries(files)) {
  if (path.includes('/listening/') && task.stimulus) task.stimulus.durationSeconds = 20;
}
const catalog = createContentCatalog(files);
const fixtureTasks = lookupOf(files);
const T0 = new Date('2026-12-01T10:00:00Z').getTime();
// Reading 120 s, play 20 s, pause 30 s, play 20 s, review 60 s.
const READING = 120;
const PLAY = 20;
const PAUSE = 30;
const REVIEW = 60;

interface PlayCall {
  src: string;
  currentTime: number;
}
let playCalls: PlayCall[];
let pauseCalls: number;
// play()/pause() of the silent unlock (data: URI) and of recordings, in call order.
let log: string[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(T0);
  playCalls = [];
  pauseCalls = 0;
  log = [];
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    const src = this.getAttribute('src') ?? '';
    log.push(src.startsWith('data:') ? 'unlock-play' : 'play');
    if (!src.startsWith('data:')) playCalls.push({ src, currentTime: this.currentTime });
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    log.push((this.getAttribute('src') ?? '').startsWith('data:') ? 'unlock-pause' : 'pause');
    pauseCalls += 1;
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve({ ok: true, status: 200 })),
  );
});
afterEach(() => {
  Reflect.deleteProperty(document, 'visibilityState');
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function advance(seconds: number) {
  act(() => {
    vi.advanceTimersByTime(seconds * 1000);
  });
}

async function startListening(repos = createMemoryRepositories()) {
  window.location.hash = '#/listening/section';
  const view = renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByText(/Reading time/);
  return { ...view, repos };
}

it('starts in the reading phase with a countdown and no audio controls', async () => {
  await startListening();
  expect(screen.getByText(/Reading time/)).toBeInTheDocument();
  expect(screen.getByText('2:00')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /play/i })).not.toBeInTheDocument();
  expect(playCalls).toHaveLength(0);
});

it('orders the play at offset 5 s once the reading time and 5 s have passed', async () => {
  await startListening();
  advance(READING + 5);
  const last = playCalls.at(-1);
  expect(last?.src).toContain('content-audio/b1/b1-listening-matching-0002.opus');
  expect(last?.currentTime).toBeCloseTo(5, 0);
  expect(screen.getByText(/Listening 1 of 2/)).toBeInTheDocument();
});

it('resumes inside the second listening at its offset, without going back to the first', async () => {
  const repos = createMemoryRepositories();
  const first = await startListening(repos);
  first.unmount();
  playCalls = [];

  // second play of task 1 starts at READING + PLAY + PAUSE; go 2 s into it
  vi.setSystemTime(T0 + (READING + PLAY + PAUSE + 2) * 1000);
  window.location.hash = '#/listening/section';
  renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
  expect(playCalls).toHaveLength(1);
  expect(playCalls[0]?.src).toContain('b1-listening-matching-0002.opus');
  expect(playCalls[0]?.currentTime).toBeCloseTo(2, 0);
  expect(screen.getByText(/Listening 2 of 2/)).toBeInTheDocument();
});

it('moves to the next task after the review and submits at the end', async () => {
  const { repos } = await startListening();
  const perTask = READING + PLAY + PAUSE + PLAY + REVIEW;
  advance(perTask + 1);
  expect(await screen.findByText(/Task 2 of 3/)).toBeInTheDocument();
  advance(perTask * 2);
  expect(await screen.findByText(/\/26/)).toBeInTheDocument();
  const [done] = await repos.attempts.listRecent('listening', 1);
  expect(done?.status).toBe('completed');
  expect(done?.timedOut).toBeFalsy();
  expect(pauseCalls).toBeGreaterThan(0);
});

it('lets the user answer the tasks already started in any phase', async () => {
  const { repos } = await startListening();
  await userEvent.selectOptions(screen.getByLabelText('Item 1'), 'A');
  const stored = await repos.attempts.getInProgress('listening');
  expect(stored?.tasks[0]?.answers).toEqual({ '1': 'A' });
  // tasks that have not started are not shown yet
  expect(screen.queryByText('Task 2 of 3')).not.toBeInTheDocument();
});

it('does not let the section start when an audio file cannot be loaded, and says why', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve(
        url.includes('b1-listening-matching-0003')
          ? { ok: false, status: 404 }
          : { ok: true, status: 200 },
      ),
    ),
  );
  const repos = createMemoryRepositories();
  window.location.hash = '#/listening/section';
  renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/recordings/i);
  expect(screen.queryByText(/Reading time/)).not.toBeInTheDocument();
  expect(await repos.attempts.getInProgress('listening')).toBeUndefined();
});

it('shows the audio problem when the check cannot reach the network', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('offline'))),
  );
  const repos = createMemoryRepositories();
  window.location.hash = '#/listening/section';
  renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(await repos.attempts.getInProgress('listening')).toBeUndefined();
});

it('unlocks the shared audio element inside the Start click (play then pause, synchronously)', async () => {
  await startListening();
  expect(log.slice(0, 2)).toEqual(['unlock-play', 'unlock-pause']);
  expect(playCalls).toHaveLength(0);
});

it('unlocks the shared audio element inside the Resume click when no gesture came before', async () => {
  const repos = createMemoryRepositories();
  const first = await startListening(repos);
  first.unmount();
  log.length = 0;
  vi.setSystemTime(T0 + (READING + PLAY + PAUSE + 2) * 1000);
  const attempt = await repos.attempts.getInProgress('listening');
  const tasks = resolveSectionTasks(attempt as Attempt, fixtureTasks);
  render(
    <RepositoryProvider repos={repos}>
      <ListeningSection
        initial={attempt as Attempt}
        tasks={tasks as SectionTask[]}
        audioUnlocked={false}
        onFinished={() => undefined}
      />
    </RepositoryProvider>,
  );
  expect(playCalls).toHaveLength(0);
  expect(
    screen.getByText('Tap Resume to continue the recording from where the section is now.'),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Your phone paused the audio/)).not.toBeInTheDocument();
  await userEvent.click(await screen.findByRole('button', { name: 'Resume' }));
  const firstPlay = log.indexOf('play');
  expect(log.indexOf('unlock-play')).toBeGreaterThanOrEqual(0);
  expect(log.indexOf('unlock-pause')).toBe(log.indexOf('unlock-play') + 1);
  expect(log.indexOf('unlock-play')).toBeLessThan(firstPlay);
});

it('unlocks the shared audio element inside the Continue click too', async () => {
  const repos = createMemoryRepositories();
  const first = await startListening(repos);
  first.unmount();
  log.length = 0;
  vi.setSystemTime(T0 + (READING + PLAY + PAUSE + 2) * 1000);
  window.location.hash = '#/listening/section';
  renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
  expect(log.slice(0, 2)).toEqual(['unlock-play', 'unlock-pause']);
});

it('Continue on the resume screen starts the listening without an internal Resume button', async () => {
  const repos = createMemoryRepositories();
  const first = await startListening(repos);
  first.unmount();
  vi.setSystemTime(T0 + (READING + PLAY + PAUSE + 2) * 1000);
  window.location.hash = '#/listening/section';
  renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
  expect(screen.getByText(/Listening 2 of 2/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
});

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function externalPause() {
  act(() => {
    sharedAudio().dispatchEvent(new Event('pause'));
  });
}

it('resyncs after an external pause when the page becomes visible again', async () => {
  await startListening();
  advance(READING + 5);
  playCalls = [];
  setVisibility('hidden');
  externalPause();
  // 3 s later, without a clock tick, the page comes back
  vi.setSystemTime(T0 + (READING + 8) * 1000);
  setVisibility('visible');
  expect(playCalls).toHaveLength(1);
  expect(playCalls[0]?.src).toContain('b1-listening-matching-0002.opus');
  expect(playCalls[0]?.currentTime).toBeCloseTo(8, 0);
});

it('resyncs after an external pause on the next clock tick', async () => {
  await startListening();
  advance(READING + 5);
  playCalls = [];
  externalPause();
  advance(1);
  expect(playCalls).toHaveLength(1);
  expect(playCalls[0]?.currentTime).toBeCloseTo(6, 0);
  advance(1);
  expect(playCalls).toHaveLength(1);
});

it('shows Resume when the resync play() is rejected', async () => {
  await startListening();
  advance(READING + 5);
  expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() =>
    Promise.reject(new DOMException('blocked', 'NotAllowedError')),
  );
  setVisibility('hidden');
  externalPause();
  setVisibility('visible');
  expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument();
});

it('does not show Resume when play() is only interrupted (AbortError)', async () => {
  await startListening();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() =>
    Promise.reject(new DOMException('interrupted', 'AbortError')),
  );
  advance(READING + 5);
  await act(async () => {
    await Promise.resolve();
  });
  expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
});

it('ignores the pause of leaving a play phase', async () => {
  await startListening();
  advance(READING + 5);
  advance(PLAY); // now in the pause between plays
  playCalls = [];
  externalPause();
  advance(1);
  setVisibility('visible');
  expect(playCalls).toHaveLength(0);
});

it('explains under the Resume button that the phone paused the audio', async () => {
  await startListening();
  advance(READING + 5);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() =>
    Promise.reject(new DOMException('blocked', 'NotAllowedError')),
  );
  externalPause();
  advance(1);
  expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument();
  expect(
    screen.getByText('Tap Resume to continue the recording. Your phone paused the audio.'),
  ).toBeInTheDocument();
  expect(screen.queryByText(/from where the section is now/)).not.toBeInTheDocument();
});

it('ignores the pause of the silent unlock source during a play phase', async () => {
  await startListening();
  advance(READING + 5);
  playCalls = [];
  const el = sharedAudio();
  const recording = el.getAttribute('src') ?? '';
  // The unlock's pause() event arrives asynchronously, while the silent source is still set.
  el.setAttribute('src', 'data:audio/wav;base64,AAAA');
  externalPause();
  el.setAttribute('src', recording);
  advance(1);
  expect(playCalls).toHaveLength(0);
});

it('ignores a stale pause event that arrives after the recording is already playing', async () => {
  await startListening();
  advance(READING + 5);
  playCalls = [];
  const el = sharedAudio();
  Object.defineProperty(el, 'paused', { configurable: true, get: () => false });
  externalPause();
  Reflect.deleteProperty(el, 'paused');
  advance(1);
  expect(playCalls).toHaveLength(0);
});
