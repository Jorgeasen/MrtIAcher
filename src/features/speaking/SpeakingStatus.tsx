import { useTranslation } from 'react-i18next';

/** "Recording" (or "Transcribing") while the microphone is in use, "Not recording" otherwise. */
export function RecordingIndicator({
  state,
  transcribing,
}: {
  state: string;
  transcribing: boolean;
}) {
  const { t } = useTranslation();
  if (state === 'recording') {
    return (
      <p
        role="status"
        aria-label={t('speaking.recording')}
        className="flex items-center gap-2 font-medium text-red-700"
      >
        <span
          aria-hidden="true"
          className="inline-block h-3 w-3 animate-pulse rounded-full bg-red-600"
        />
        {t('speaking.recording')}
      </p>
    );
  }
  if (transcribing) {
    // Not recording, but the speech still leaves the device for the transcription service.
    return (
      <p
        role="status"
        aria-label={t('speaking.transcribing')}
        className="flex items-center gap-2 font-medium text-amber-800"
      >
        <span
          aria-hidden="true"
          className="inline-block h-3 w-3 animate-pulse rounded-full bg-amber-600"
        />
        {t('speaking.transcribing')}
      </p>
    );
  }
  return <p className="text-sm text-slate-600">{t('speaking.notRecording')}</p>;
}

/** Why the practice is not being recorded or transcribed. */
export function SpeakingProblems({
  recordingState,
  transcriptState,
}: {
  recordingState: string;
  transcriptState: string;
}) {
  const { t } = useTranslation();
  const messages: string[] = [];
  if (recordingState === 'denied') messages.push(t('speaking.denied'));
  if (recordingState === 'failed') messages.push(t('speaking.recordFailed'));
  if (recordingState === 'unsupported') messages.push(t('speaking.recordingUnsupported'));
  if (transcriptState === 'unavailable') {
    // "The recording goes on" only holds while something is being recorded.
    messages.push(
      recordingState === 'recording'
        ? t('speaking.transcriptUnavailable')
        : t('speaking.transcriptFailed'),
    );
  }
  if (messages.length === 0) return null;
  return (
    <div role="alert" className="space-y-1 text-sm text-amber-800">
      {messages.map((m) => (
        <p key={m}>{m}</p>
      ))}
    </div>
  );
}

/** End screen: why the transcription the learner asked for is missing. */
export function TranscriptionNotice({ problem }: { problem: 'clash' | 'failed' | undefined }) {
  const { t } = useTranslation();
  if (problem === undefined) return null;
  return (
    <p role="alert" className="text-sm text-amber-800">
      {problem === 'clash' ? t('speaking.transcriptClash') : t('speaking.transcriptFailed')}
    </p>
  );
}
