/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { BrowserRecorder, isRecordingSupported } from './recorder';
import type { Recorder } from './recorder';
import { BrowserTranscriber, isTranscriptionSupported } from './transcriber';
import type { Transcriber } from './transcriber';

/** Lo que la UI necesita de la voz; los tests inyectan dobles con `SpeechProvider`. */
export interface SpeechServices {
  createRecorder(): Recorder;
  createTranscriber(): Transcriber;
  recordingSupported: boolean;
  transcriptionSupported: boolean;
}

/** Implementaciones del navegador; el soporte se consulta al crearlas (no al cargar el módulo). */
function browserSpeech(): SpeechServices {
  return {
    createRecorder: () => new BrowserRecorder(),
    createTranscriber: () => new BrowserTranscriber(),
    recordingSupported: isRecordingSupported(),
    transcriptionSupported: isTranscriptionSupported(),
  };
}

const SpeechContext = createContext<SpeechServices | null>(null);

export function SpeechProvider({
  services,
  children,
}: {
  services: SpeechServices;
  children: ReactNode;
}) {
  return <SpeechContext.Provider value={services}>{children}</SpeechContext.Provider>;
}

/** Servicios de voz: los del `SpeechProvider` más cercano o, sin él, los del navegador. */
export function useSpeech(): SpeechServices {
  const injected = useContext(SpeechContext);
  const browser = useMemo(() => browserSpeech(), []); // un solo objeto por componente (dependencias estables)
  return injected ?? browser;
}
