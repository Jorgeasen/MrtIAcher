import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowserTranscriber, isTranscriptionSupported } from './transcriber';

interface StubResult {
  isFinal: boolean;
  transcript: string;
}

class StubRecognition {
  static instances: StubRecognition[] = [];
  lang = '';
  continuous = false;
  interimResults = true;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  starts = 0;
  constructor() {
    StubRecognition.instances.push(this);
  }
  start() {
    this.starts += 1;
  }
  stop() {
    this.onend?.();
  }
  abort() {
    this.onend?.();
  }
  /** Fires a result event the way Chrome does: all results so far, from `resultIndex` on are new. */
  emit(results: StubResult[], resultIndex: number) {
    const list = results.map((r) => Object.assign([{ transcript: r.transcript }], r));
    this.onresult?.({ resultIndex, results: list });
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  StubRecognition.instances = [];
});

function latest(): StubRecognition {
  const instance = StubRecognition.instances.at(-1);
  if (!instance) throw new Error('no recognition');
  return instance;
}

describe('isTranscriptionSupported', () => {
  it('is false without SpeechRecognition', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    expect(isTranscriptionSupported()).toBe(false);
  });

  it('accepts the webkit-prefixed constructor', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', StubRecognition);
    expect(isTranscriptionSupported()).toBe(true);
  });
});

describe('BrowserTranscriber', () => {
  it('listens continuously in en-GB and joins the final results', async () => {
    vi.stubGlobal('SpeechRecognition', StubRecognition);
    const transcriber = new BrowserTranscriber();
    await transcriber.start(() => {});
    const recognition = latest();
    expect(recognition.lang).toBe('en-GB');
    expect(recognition.continuous).toBe(true);
    expect(recognition.starts).toBe(1);

    recognition.emit([{ isFinal: true, transcript: 'I usually go ' }], 0);
    recognition.emit(
      [
        { isFinal: true, transcript: 'I usually go ' },
        { isFinal: false, transcript: 'to the beach' },
      ],
      1,
    );
    recognition.emit(
      [
        { isFinal: true, transcript: 'I usually go ' },
        { isFinal: true, transcript: ' to the beach with my family' },
      ],
      1,
    );
    expect(await transcriber.stop()).toBe('I usually go to the beach with my family');
  });

  it('restarts when the browser ends recognition on its own', async () => {
    vi.stubGlobal('SpeechRecognition', StubRecognition);
    const transcriber = new BrowserTranscriber();
    await transcriber.start(() => {});
    const recognition = latest();
    recognition.emit([{ isFinal: true, transcript: 'first part' }], 0);
    recognition.onend?.(); // Chrome stops after a while
    expect(recognition.starts).toBe(2);
    recognition.emit([{ isFinal: true, transcript: 'second part' }], 0); // a new session
    expect(await transcriber.stop()).toBe('first part second part');
  });

  it('reports errors through onError and does not restart after them', async () => {
    vi.stubGlobal('SpeechRecognition', StubRecognition);
    const onError = vi.fn();
    const transcriber = new BrowserTranscriber();
    await transcriber.start(onError);
    const recognition = latest();
    recognition.emit([{ isFinal: true, transcript: 'hello' }], 0);
    recognition.onerror?.({ error: 'audio-capture' });
    recognition.onend?.();
    expect(onError).toHaveBeenCalledWith('audio-capture');
    expect(recognition.starts).toBe(1);
    expect(await transcriber.stop()).toBe('hello');
  });

  it('keeps going after a no-speech pause without reporting it', async () => {
    vi.stubGlobal('SpeechRecognition', StubRecognition);
    const onError = vi.fn();
    const transcriber = new BrowserTranscriber();
    await transcriber.start(onError);
    const recognition = latest();
    recognition.onerror?.({ error: 'no-speech' });
    recognition.onend?.();
    expect(onError).not.toHaveBeenCalled();
    expect(recognition.starts).toBe(2);
  });

  it('reports not-supported when the browser has no recognition', async () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    const onError = vi.fn();
    const transcriber = new BrowserTranscriber();
    await transcriber.start(onError);
    expect(onError).toHaveBeenCalledWith('not-supported');
    expect(await transcriber.stop()).toBe('');
  });
});
