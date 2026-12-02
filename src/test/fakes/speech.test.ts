import { describe, expect, it, vi } from 'vitest';
import { RecorderError } from '../../speech/recorder';
import { fakeSpeech, FakeRecorder, FakeTranscriber } from './speech';

describe('FakeRecorder', () => {
  it('returns a canned result and tracks start and stop', async () => {
    const recorder = new FakeRecorder({
      result: { durationMs: 5000, silences: [{ startMs: 1000, endMs: 4500 }] },
      level: 0.3,
    });
    expect(recorder.started).toBe(false);
    await recorder.start();
    expect(recorder.started).toBe(true);
    expect(recorder.level()).toBe(0.3);
    const result = await recorder.stop();
    expect(recorder.stopped).toBe(true);
    expect(result).toMatchObject({
      mimeType: 'audio/webm;codecs=opus',
      durationMs: 5000,
      silences: [{ startMs: 1000, endMs: 4500 }],
    });
    expect(result.data.byteLength).toBeGreaterThan(0);
  });

  it('simulates a refused microphone permission', async () => {
    const recorder = new FakeRecorder({ denyPermission: true });
    await expect(recorder.start()).rejects.toBeInstanceOf(RecorderError);
    await expect(recorder.start()).rejects.toMatchObject({ code: 'not-allowed' });
    expect(recorder.started).toBe(false);
  });
});

describe('FakeTranscriber', () => {
  it('returns a canned transcript', async () => {
    const transcriber = new FakeTranscriber({ transcript: 'Hello there' });
    const onError = vi.fn();
    await transcriber.start(onError);
    expect(await transcriber.stop()).toBe('Hello there');
    expect(onError).not.toHaveBeenCalled();
  });

  it('simulates an error code on start', async () => {
    const transcriber = new FakeTranscriber({ errorCode: 'audio-capture' });
    const onError = vi.fn();
    await transcriber.start(onError);
    expect(onError).toHaveBeenCalledWith('audio-capture');
  });

  it('can fail later, while recording goes on', async () => {
    const transcriber = new FakeTranscriber({ transcript: 'partial' });
    const onError = vi.fn();
    await transcriber.start(onError);
    transcriber.fail('network');
    expect(onError).toHaveBeenCalledWith('network');
    expect(await transcriber.stop()).toBe('partial');
  });
});

describe('fakeSpeech', () => {
  it('creates fakes with the given options and keeps them for inspection', () => {
    const speech = fakeSpeech({
      recorder: { denyPermission: true },
      transcriber: { transcript: 'x' },
      transcriptionSupported: false,
    });
    expect(speech.recordingSupported).toBe(true);
    expect(speech.transcriptionSupported).toBe(false);
    const recorder = speech.createRecorder();
    const transcriber = speech.createTranscriber();
    expect(speech.recorders).toEqual([recorder]);
    expect(speech.transcribers).toEqual([transcriber]);
  });
});
