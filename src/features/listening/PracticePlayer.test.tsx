import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PracticePlayer } from './PracticePlayer';

function setup(props: Partial<Parameters<typeof PracticePlayer>[0]> = {}) {
  const onPlaysChange = vi.fn();
  const utils = render(
    <PracticePlayer
      src="/audio.opus"
      durationSeconds={4}
      examPlays={2}
      plays={0}
      onPlaysChange={onPlaysChange}
      {...props}
    />,
  );
  const audio = utils.container.querySelector('audio') as HTMLAudioElement;
  return { audio, onPlaysChange };
}

it('counts one listen each time the audio reaches the end', () => {
  const { audio, onPlaysChange } = setup();
  expect(screen.getByText('Played 0 times · in the exam: 2')).toBeInTheDocument();
  fireEvent.ended(audio);
  expect(screen.getByText('Played 1 time · in the exam: 2')).toBeInTheDocument();
  fireEvent.ended(audio);
  expect(screen.getByText('Played 2 times · in the exam: 2')).toBeInTheDocument();
  expect(onPlaysChange).toHaveBeenLastCalledWith(2);
});

it('shows "Audio unavailable" and retries', () => {
  const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  const { audio } = setup();
  fireEvent.error(audio);
  expect(screen.getByText('Audio unavailable')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.queryByText('Audio unavailable')).not.toBeInTheDocument();
  expect(load).toHaveBeenCalled();
  load.mockRestore();
});

it('toggles play and pause', () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const { audio } = setup();
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(play).toHaveBeenCalled();
  fireEvent.play(audio);
  fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
  expect(pause).toHaveBeenCalled();
  play.mockRestore();
  pause.mockRestore();
});

it('omits the exam comparison when there is no exam limit', () => {
  setup({ examPlays: undefined, plays: 3 });
  expect(screen.getByText('Played 3 times')).toBeInTheDocument();
});

it('pre-warms the audio cache with a plain GET when it mounts', () => {
  const fetchMock = vi.fn(() => Promise.resolve({ ok: true, status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  setup({ src: '/prewarm.opus' });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit | undefined];
  expect(url).toBe('/prewarm.opus');
  expect(init?.method ?? 'GET').toBe('GET');
  expect(new Headers(init?.headers).has('Range')).toBe(false);
  vi.unstubAllGlobals();
});

it('does not report "Audio unavailable" when play() is aborted', async () => {
  const play = vi
    .spyOn(HTMLMediaElement.prototype, 'play')
    .mockRejectedValue(new DOMException('interrupted', 'AbortError'));
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await Promise.resolve();
  await Promise.resolve();
  expect(screen.queryByText('Audio unavailable')).not.toBeInTheDocument();
  play.mockRestore();
});

it('reports "Audio unavailable" when play() fails for another reason', async () => {
  const play = vi
    .spyOn(HTMLMediaElement.prototype, 'play')
    .mockRejectedValue(new DOMException('no', 'NotAllowedError'));
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(await screen.findByText('Audio unavailable')).toBeInTheDocument();
  play.mockRestore();
});
