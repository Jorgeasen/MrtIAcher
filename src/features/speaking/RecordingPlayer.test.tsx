import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RecordingPlayer } from './RecordingPlayer';

const recording = { data: new Uint8Array([1, 2, 3]).buffer, mimeType: 'audio/webm;codecs=opus' };

afterEach(() => {
  vi.restoreAllMocks();
});

/** Replaces `duration` and `currentTime` of the element with controllable fakes. */
function mockMedia(element: HTMLMediaElement, initialDuration: number) {
  const media = { duration: initialDuration, writes: [] as number[] };
  Object.defineProperty(element, 'duration', { configurable: true, get: () => media.duration });
  Object.defineProperty(element, 'currentTime', {
    configurable: true,
    get: () => media.writes.at(-1) ?? 0,
    set: (value: number) => {
      media.writes.push(value);
    },
  });
  return media;
}

function player() {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const view = render(<RecordingPlayer recording={recording} />);
  const audio = screen.getByLabelText<HTMLAudioElement>('Your recording');
  return { ...view, audio, play };
}

it('forces the browser to work out an unknown (Infinity) duration so the recording can be sought', () => {
  const { audio, play } = player();
  const media = mockMedia(audio, Infinity);
  audio.dispatchEvent(new Event('loadedmetadata'));
  expect(media.writes).toEqual([1e101]);

  // Still unknown: nothing changes yet.
  audio.dispatchEvent(new Event('timeupdate'));
  expect(media.writes).toEqual([1e101]);

  media.duration = 12.5;
  audio.dispatchEvent(new Event('durationchange'));
  expect(media.writes).toEqual([1e101, 0]);

  // Done once: later events leave the position alone.
  audio.dispatchEvent(new Event('timeupdate'));
  audio.dispatchEvent(new Event('durationchange'));
  expect(media.writes).toEqual([1e101, 0]);
  expect(play).not.toHaveBeenCalled();
});

it('also handles a NaN duration and finishes on timeupdate', () => {
  const { audio, play } = player();
  const media = mockMedia(audio, NaN);
  audio.dispatchEvent(new Event('loadedmetadata'));
  expect(media.writes).toEqual([1e101]);
  media.duration = 3;
  audio.dispatchEvent(new Event('timeupdate'));
  expect(media.writes).toEqual([1e101, 0]);
  expect(play).not.toHaveBeenCalled();
});

it('gives up after a while and goes back to the start when no duration ever arrives', () => {
  vi.useFakeTimers();
  try {
    const { audio, play } = player();
    const media = mockMedia(audio, Infinity);
    audio.dispatchEvent(new Event('loadedmetadata'));
    expect(media.writes).toEqual([1e101]);
    vi.advanceTimersByTime(2000);
    expect(media.writes).toEqual([1e101, 0]);
    // No longer fixing: a later event does not move the position again.
    media.duration = 5;
    audio.dispatchEvent(new Event('durationchange'));
    expect(media.writes).toEqual([1e101, 0]);
    expect(play).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it('leaves a recording with a known duration alone', () => {
  const { audio } = player();
  const media = mockMedia(audio, 42);
  audio.dispatchEvent(new Event('loadedmetadata'));
  audio.dispatchEvent(new Event('durationchange'));
  expect(media.writes).toEqual([]);
});

it('stops listening when it is removed', () => {
  const { audio, unmount } = player();
  const media = mockMedia(audio, Infinity);
  unmount();
  audio.dispatchEvent(new Event('loadedmetadata'));
  expect(media.writes).toEqual([]);
});
