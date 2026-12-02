// Transcripción opcional con SpeechRecognition / webkitSpeechRecognition (el audio sale del dispositivo
// hacia el servicio del navegador). Puede fallar sin afectar a la grabación: los errores van a
// `onError` y `start()` no rechaza nunca.

export interface Transcriber {
  /** Empieza a escuchar; los errores (p. ej. 'not-allowed', 'audio-capture', 'network') van a `onError`. */
  start(onError: (code: string) => void): Promise<void>;
  /** Deja de escuchar y devuelve los resultados finales unidos ('' si no hubo ninguno). */
  stop(): Promise<string>;
}

// Tipos mínimos: TypeScript no trae la Web Speech API.
interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly [index: number]: RecognitionAlternative | undefined;
}
interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | undefined {
  const scope = globalThis as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

export function isTranscriptionSupported(): boolean {
  return recognitionConstructor() !== undefined;
}

export const TRANSCRIPTION_LANG = 'en-GB';

/** Errores tras los que se sigue escuchando: una pausa larga no es un fallo. */
const NON_FATAL_ERRORS = new Set(['no-speech']);

/** Tiempo máximo de espera al evento `end` tras `stop()`. */
const STOP_TIMEOUT_MS = 2000;

export class BrowserTranscriber implements Transcriber {
  private recognition: Recognition | undefined;
  private committed: string[] = []; // resultados finales de sesiones de reconocimiento ya cerradas
  private current: string[] = []; // resultados finales de la sesión abierta, por índice
  private stopping = false;
  private failed = false;
  private ended: (() => void) | undefined;

  start(onError: (code: string) => void): Promise<void> {
    const Constructor = recognitionConstructor();
    if (!Constructor) {
      onError('not-supported');
      return Promise.resolve();
    }
    const recognition = new Constructor();
    recognition.lang = TRANSCRIPTION_LANG;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result?.isFinal) this.current[i] = result[0]?.transcript.trim() ?? '';
      }
    };
    recognition.onerror = (event) => {
      if (NON_FATAL_ERRORS.has(event.error)) return;
      this.failed = true;
      onError(event.error);
    };
    recognition.onend = () => {
      this.commit();
      if (this.stopping || this.failed) {
        this.ended?.();
        return;
      }
      // El navegador corta el reconocimiento continuo tras un rato o una pausa: se reanuda.
      try {
        recognition.start();
      } catch {
        this.failed = true;
        onError('restart-failed');
      }
    };
    this.recognition = recognition;
    try {
      recognition.start();
    } catch {
      this.failed = true;
      onError('start-failed');
    }
    return Promise.resolve();
  }

  async stop(): Promise<string> {
    const recognition = this.recognition;
    if (recognition && !this.failed && !this.stopping) {
      this.stopping = true;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, STOP_TIMEOUT_MS);
        this.ended = () => {
          clearTimeout(timer);
          resolve();
        };
        try {
          recognition.stop();
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    }
    this.stopping = true;
    this.commit();
    return this.committed.join(' ');
  }

  private commit() {
    this.committed.push(...this.current.filter((text) => text.length > 0));
    this.current = [];
  }
}
