import { RecorderError } from '../../speech/recorder';
import type { Recorder, RecorderErrorCode, RecordingResult } from '../../speech/recorder';
import type { SpeechServices } from '../../speech/SpeechProvider';
import type { Transcriber } from '../../speech/transcriber';

export interface FakeRecorderOptions {
  /** `start()` rechaza como si el usuario negara el micrófono. */
  denyPermission?: boolean;
  /** `start()` rechaza con este código (tiene prioridad sobre `denyPermission`). */
  startError?: RecorderErrorCode;
  /** Campos del resultado de `stop()`; el resto toma valores por defecto. */
  result?: Partial<RecordingResult>;
  level?: number;
}

/** Doble de `Recorder`: no toca el navegador; devuelve un resultado preparado. */
export class FakeRecorder implements Recorder {
  started = false;
  stopped = false;

  constructor(private readonly options: FakeRecorderOptions = {}) {}

  start(): Promise<void> {
    const code = this.options.startError ?? (this.options.denyPermission ? 'not-allowed' : null);
    if (code) return Promise.reject(new RecorderError(code));
    this.started = true;
    return Promise.resolve();
  }

  stop(): Promise<RecordingResult> {
    if (!this.started) return Promise.reject(new Error('not recording'));
    this.started = false;
    this.stopped = true;
    return Promise.resolve({
      data: new Uint8Array([1, 2, 3, 4]).buffer,
      mimeType: 'audio/webm;codecs=opus',
      durationMs: 60_000,
      silences: [],
      ...this.options.result,
    });
  }

  level(): number {
    return this.started ? (this.options.level ?? 0.1) : 0;
  }
}

export interface FakeTranscriberOptions {
  transcript?: string;
  /** Código que se pasa a `onError` al empezar (p. ej. 'not-allowed', 'audio-capture'). */
  errorCode?: string;
}

/** Doble de `Transcriber`: devuelve una transcripción preparada y puede simular errores. */
export class FakeTranscriber implements Transcriber {
  started = false;
  stopped = false;
  private onError: ((code: string) => void) | undefined;

  constructor(private readonly options: FakeTranscriberOptions = {}) {}

  start(onError: (code: string) => void): Promise<void> {
    this.started = true;
    this.onError = onError;
    if (this.options.errorCode !== undefined) onError(this.options.errorCode);
    return Promise.resolve();
  }

  /** Simula un error del reconocimiento a mitad de la práctica. */
  fail(code: string) {
    this.onError?.(code);
  }

  stop(): Promise<string> {
    this.stopped = true;
    return Promise.resolve(this.options.transcript ?? '');
  }
}

export interface FakeSpeech extends SpeechServices {
  recorders: FakeRecorder[];
  transcribers: FakeTranscriber[];
}

/** Servicios de voz falsos para `SpeechProvider`; guardan los dobles creados para inspeccionarlos. */
export function fakeSpeech(
  options: {
    recorder?: FakeRecorderOptions;
    transcriber?: FakeTranscriberOptions;
    recordingSupported?: boolean;
    transcriptionSupported?: boolean;
  } = {},
): FakeSpeech {
  const recorders: FakeRecorder[] = [];
  const transcribers: FakeTranscriber[] = [];
  return {
    recorders,
    transcribers,
    recordingSupported: options.recordingSupported ?? true,
    transcriptionSupported: options.transcriptionSupported ?? true,
    createRecorder() {
      const recorder = new FakeRecorder(options.recorder);
      recorders.push(recorder);
      return recorder;
    },
    createTranscriber() {
      const transcriber = new FakeTranscriber(options.transcriber);
      transcribers.push(transcriber);
      return transcriber;
    },
  };
}
