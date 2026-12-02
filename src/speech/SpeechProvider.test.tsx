import { render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeSpeech } from '../test/fakes/speech';
import { BrowserRecorder } from './recorder';
import { SpeechProvider, useSpeech } from './SpeechProvider';
import { BrowserTranscriber } from './transcriber';

afterEach(() => {
  vi.unstubAllGlobals();
});

function Probe() {
  const speech = useSpeech();
  return (
    <p>
      {String(speech.recordingSupported)} {String(speech.transcriptionSupported)}
    </p>
  );
}

describe('useSpeech', () => {
  it('uses the injected services inside a SpeechProvider', () => {
    const speech = fakeSpeech({ transcriptionSupported: false });
    render(
      <SpeechProvider services={speech}>
        <Probe />
      </SpeechProvider>,
    );
    expect(screen.getByText('true false')).toBeInTheDocument();
  });

  it('falls back to the browser implementations without a provider', () => {
    vi.stubGlobal('MediaRecorder', undefined);
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    const { result } = renderHook(() => useSpeech());
    expect(result.current.recordingSupported).toBe(false);
    expect(result.current.transcriptionSupported).toBe(false);
    expect(result.current.createRecorder()).toBeInstanceOf(BrowserRecorder);
    expect(result.current.createTranscriber()).toBeInstanceOf(BrowserTranscriber);
  });

  it('keeps the same browser services object across renders', () => {
    const { result, rerender } = renderHook(() => useSpeech());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
