import { detectSilences } from '../domain/silences';
import type { Silence } from '../domain/silences';

// Grabación con MediaRecorder + getUserMedia. Las APIs del navegador solo se usan aquí y en
// `transcriber.ts`; la UI recibe un `Recorder` por `useSpeech()` (y los tests, un doble).

export interface RecordingResult {
  data: ArrayBuffer;
  mimeType: string;
  durationMs: number;
  silences: Silence[];
}

export interface Recorder {
  /** Abre el micrófono y empieza a grabar. Llamar solo tras un gesto del usuario. */
  start(): Promise<void>;
  /** Para la grabación, cierra el micrófono y devuelve el audio con sus silencios. */
  stop(): Promise<RecordingResult>;
  /** Nivel RMS actual (0–1) para el indicador; 0 si no hay medidor. */
  level(): number;
}

/** `cancelled`: `stop()` llegó mientras se esperaba el permiso del micrófono. */
export type RecorderErrorCode =
  'not-supported' | 'not-allowed' | 'no-device' | 'failed' | 'cancelled';

export class RecorderError extends Error {
  override readonly name = 'RecorderError';
  constructor(
    readonly code: RecorderErrorCode,
    options?: { cause?: unknown },
  ) {
    super(`recording failed: ${code}`, options);
  }
}

/** Formatos por orden de preferencia: webm/opus (Chrome, Firefox), mp4/aac (Safari), webm. */
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'] as const;

export function pickMimeType(isTypeSupported: (t: string) => boolean): string | undefined {
  return MIME_TYPES.find((t) => isTypeSupported(t));
}

/** Intervalo de muestreo del nivel de audio. */
export const SAMPLE_INTERVAL_MS = 100;
/** RMS por debajo del cual una muestra cuenta como silencio (voz normal: ~0,05–0,3). */
export const SILENCE_THRESHOLD = 0.01;

/** How long `stop()` waits for the MediaRecorder `onstop` event. */
export const STOP_TIMEOUT_MS = 3000;

export function isRecordingSupported(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

function toRecorderError(error: unknown): RecorderError {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return new RecorderError('not-allowed', { cause: error });
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return new RecorderError('no-device', { cause: error });
  }
  return new RecorderError('failed', { cause: error });
}

interface LevelMeter {
  read(): number;
  close(): void;
}

/** Medidor RMS con un AnalyserNode; `undefined` si el navegador no tiene Web Audio. */
function createLevelMeter(stream: MediaStream): LevelMeter | undefined {
  if (typeof AudioContext === 'undefined') return undefined;
  let context: AudioContext | undefined;
  try {
    context = new AudioContext();
    void context.resume().catch(() => {});
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    const opened = context;
    const buffer = new Float32Array(analyser.fftSize);
    return {
      read() {
        analyser.getFloatTimeDomainData(buffer);
        let sum = 0;
        for (const value of buffer) sum += value * value;
        return Math.sqrt(sum / buffer.length);
      },
      close() {
        source.disconnect();
        void opened.close().catch(() => {});
      },
    };
  } catch {
    // iOS limits the open contexts: do not leak this one.
    void context?.close().catch(() => {});
    return undefined; // sin medidor se graba igual, sin nivel ni silencios
  }
}

interface Session {
  stream: MediaStream;
  mediaRecorder: MediaRecorder;
  mimeType: string;
  chunks: Blob[];
  meter: LevelMeter | undefined;
  timer: ReturnType<typeof setInterval>;
  startedAt: number;
  samples: { tMs: number; rms: number }[];
  level: number;
}

function stopTracks(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

/**
 * Un `start()` a la vez: mientras se espera el permiso, otro `start()` rechaza y `stop()` cancela
 * (el micrófono se cierra en cuanto llega el permiso). El micrófono, el medidor y el temporizador se
 * liberan siempre, también si algo falla.
 */
export class BrowserRecorder implements Recorder {
  private session: Session | undefined;
  private pending: { cancelled: boolean; done: Promise<void> } | undefined;

  async start(): Promise<void> {
    if (this.session || this.pending) throw new Error('already recording');
    if (!isRecordingSupported()) throw new RecorderError('not-supported');
    const pending = { cancelled: false, done: Promise.resolve() };
    const done = this.open(pending);
    pending.done = done.catch(() => {});
    this.pending = pending;
    try {
      await done;
    } finally {
      this.pending = undefined;
    }
  }

  private async open(pending: { cancelled: boolean }): Promise<void> {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      throw toRecorderError(error);
    }
    if (pending.cancelled) {
      stopTracks(stream);
      throw new RecorderError('cancelled');
    }
    let meter: LevelMeter | undefined;
    let mimeType: string | undefined;
    let mediaRecorder: MediaRecorder;
    try {
      mimeType = pickMimeType((t) => MediaRecorder.isTypeSupported(t));
      mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      meter = createLevelMeter(stream);
      mediaRecorder.start();
    } catch (error) {
      meter?.close();
      stopTracks(stream);
      throw toRecorderError(error);
    }
    const session: Session = {
      stream,
      mediaRecorder,
      mimeType: mimeType ?? '',
      chunks: [],
      meter,
      startedAt: Date.now(),
      samples: [],
      level: 0,
      timer: setInterval(() => {
        if (!session.meter) return;
        session.level = session.meter.read();
        session.samples.push({ tMs: Date.now() - session.startedAt, rms: session.level });
      }, SAMPLE_INTERVAL_MS),
    };
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) session.chunks.push(event.data);
    };
    this.session = session;
  }

  async stop(): Promise<RecordingResult> {
    const pending = this.pending;
    if (pending && !this.session) {
      pending.cancelled = true;
      await pending.done;
      throw new RecorderError('cancelled');
    }
    const session = this.session;
    if (!session) throw new Error('not recording');
    this.session = undefined;
    clearInterval(session.timer);
    const durationMs = Date.now() - session.startedAt;
    const { mediaRecorder } = session;
    try {
      if (mediaRecorder.state !== 'inactive') {
        await new Promise<void>((resolve, reject) => {
          // WebKit can fail to fire `onstop`: do not leave the learner on "Stopping…".
          const timer = setTimeout(() => reject(new RecorderError('failed')), STOP_TIMEOUT_MS);
          mediaRecorder.onstop = () => {
            clearTimeout(timer);
            resolve();
          };
          try {
            mediaRecorder.stop();
          } catch (error) {
            clearTimeout(timer);
            reject(error instanceof Error ? error : new RecorderError('failed'));
          }
        });
      }
    } finally {
      stopTracks(session.stream);
      session.meter?.close();
    }
    const mimeType = mediaRecorder.mimeType || session.mimeType;
    const blob = new Blob(session.chunks, mimeType ? { type: mimeType } : undefined);
    return {
      data: await blob.arrayBuffer(),
      mimeType,
      durationMs,
      silences: detectSilences(session.samples, SILENCE_THRESHOLD),
    };
  }

  level(): number {
    return this.session?.level ?? 0;
  }
}
