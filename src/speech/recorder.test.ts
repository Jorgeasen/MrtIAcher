import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BrowserRecorder,
  isRecordingSupported,
  pickMimeType,
  RecorderError,
  SAMPLE_INTERVAL_MS,
  SILENCE_THRESHOLD,
} from './recorder';

describe('pickMimeType', () => {
  it('prefers webm/opus when it is supported', () => {
    expect(pickMimeType(() => true)).toBe('audio/webm;codecs=opus');
  });

  it('falls back to audio/mp4 (Safari)', () => {
    expect(pickMimeType((t) => t === 'audio/mp4')).toBe('audio/mp4');
  });

  it('falls back to plain audio/webm', () => {
    expect(pickMimeType((t) => t === 'audio/webm')).toBe('audio/webm');
  });

  it('returns undefined when none is supported', () => {
    expect(pickMimeType(() => false)).toBeUndefined();
  });
});

// --- Browser doubles: just enough of MediaRecorder, getUserMedia and AudioContext. ---

class StubMediaRecorder {
  static isTypeSupported = (t: string) => t === 'audio/mp4';
  static last: StubMediaRecorder | undefined;
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(
    readonly stream: MediaStream,
    readonly options?: { mimeType?: string },
  ) {
    StubMediaRecorder.last = this;
  }
  get mimeType(): string {
    return this.options?.mimeType ?? '';
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3])]) });
    this.onstop?.();
  }
}

/** The analyser returns a constant waveform of amplitude `amplitude.value` (its RMS). */
const amplitude = { value: 0.2 };

class StubAudioContext {
  closed = false;
  createMediaStreamSource() {
    return { connect: () => {}, disconnect: () => {} };
  }
  createAnalyser() {
    return {
      fftSize: 2048,
      getFloatTimeDomainData: (buffer: Float32Array) => buffer.fill(amplitude.value),
    };
  }
  resume() {
    return Promise.resolve();
  }
  close() {
    this.closed = true;
    return Promise.resolve();
  }
}

function stubBrowser(getUserMedia: () => Promise<MediaStream>) {
  const track = { stop: vi.fn() };
  vi.stubGlobal('MediaRecorder', StubMediaRecorder);
  vi.stubGlobal('AudioContext', StubAudioContext);
  vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia } });
  return track;
}

function stream(track: { stop: () => void }): MediaStream {
  return { getTracks: () => [track] } as unknown as MediaStream;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  amplitude.value = 0.2;
});

describe('isRecordingSupported', () => {
  it('is false without MediaRecorder', () => {
    vi.stubGlobal('MediaRecorder', undefined);
    expect(isRecordingSupported()).toBe(false);
  });

  it('is true with MediaRecorder and getUserMedia', () => {
    stubBrowser(() => Promise.reject(new Error('unused')));
    expect(isRecordingSupported()).toBe(true);
  });
});

describe('BrowserRecorder', () => {
  it('opens the microphone only on start and records with the supported type', async () => {
    const track = { stop: vi.fn() };
    const getUserMedia = vi.fn(() => Promise.resolve(stream(track)));
    stubBrowser(getUserMedia);
    const recorder = new BrowserRecorder();
    expect(getUserMedia).not.toHaveBeenCalled();
    await recorder.start();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(StubMediaRecorder.last?.options).toEqual({ mimeType: 'audio/mp4' });
  });

  it('samples the level every 100 ms and finds silences on stop', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const track = { stop: vi.fn() };
    stubBrowser(() => Promise.resolve(stream(track)));
    const recorder = new BrowserRecorder();
    await recorder.start();
    expect(SAMPLE_INTERVAL_MS).toBe(100);

    vi.advanceTimersByTime(1000); // speaking
    expect(recorder.level()).toBeCloseTo(0.2);
    amplitude.value = SILENCE_THRESHOLD / 2;
    vi.advanceTimersByTime(4000); // 4 s of silence
    expect(recorder.level()).toBeCloseTo(SILENCE_THRESHOLD / 2);
    amplitude.value = 0.2;
    vi.advanceTimersByTime(1000);

    const result = await recorder.stop();
    expect(result.mimeType).toBe('audio/mp4');
    expect(result.durationMs).toBe(6000);
    expect(new Uint8Array(result.data)).toEqual(new Uint8Array([1, 2, 3]));
    expect(result.silences).toEqual([{ startMs: 1100, endMs: 5100 }]);
    expect(track.stop).toHaveBeenCalled();
  });

  it('turns a refused permission into a not-allowed error', async () => {
    stubBrowser(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    await expect(new BrowserRecorder().start()).rejects.toMatchObject({
      name: 'RecorderError',
      code: 'not-allowed',
    });
  });

  it('turns a missing microphone into a no-device error', async () => {
    stubBrowser(() => Promise.reject(new DOMException('none', 'NotFoundError')));
    await expect(new BrowserRecorder().start()).rejects.toBeInstanceOf(RecorderError);
    await expect(new BrowserRecorder().start()).rejects.toMatchObject({ code: 'no-device' });
  });

  it('fails with not-supported when the browser cannot record', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    await expect(new BrowserRecorder().start()).rejects.toMatchObject({ code: 'not-supported' });
  });

  it('rejects stop before start', async () => {
    await expect(new BrowserRecorder().stop()).rejects.toThrow(/not recording/);
  });
});
