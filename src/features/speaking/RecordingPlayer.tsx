import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

/** Time allowed for the browser to work the duration out before giving up. */
const FIX_TIMEOUT_MS = 2000;

/** Far past the end of any recording: seeking there makes the browser read the whole file. */
const SEEK_TO_END = 1e101;

/**
 * Chrome's MediaRecorder writes WebM without a duration, so the loaded audio reports `Infinity`
 * (or NaN) and cannot be sought. Seeking far past the end makes the browser work the duration out;
 * the position then goes back to the start (also if no duration arrives in time). Nothing is
 * played. Returns the cleanup.
 */
function fixUnknownDuration(element: HTMLAudioElement): () => void {
  let fixing = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const known = () => Number.isFinite(element.duration);
  const onLoaded = () => {
    if (fixing || known()) return;
    fixing = true;
    element.addEventListener('durationchange', onChange);
    element.addEventListener('timeupdate', onChange);
    timer = setTimeout(finish, FIX_TIMEOUT_MS);
    element.currentTime = SEEK_TO_END;
  };
  const onChange = () => {
    if (known()) finish();
  };
  const finish = () => {
    stopFixing();
    element.currentTime = 0;
  };
  const stopFixing = () => {
    element.removeEventListener('durationchange', onChange);
    element.removeEventListener('timeupdate', onChange);
    clearTimeout(timer);
    timer = undefined;
    fixing = false;
  };
  element.addEventListener('loadedmetadata', onLoaded);
  return () => {
    element.removeEventListener('loadedmetadata', onLoaded);
    stopFixing();
  };
}

/**
 * Plays a recording kept in memory or on the device. The object URL lives as long as the player
 * (or until the audio changes) and is then revoked.
 */
export function RecordingPlayer({
  recording,
  label,
}: {
  recording: { data: ArrayBuffer; mimeType: string };
  label?: string;
}) {
  const { t } = useTranslation();
  const audio = useRef<HTMLAudioElement>(null);
  const { data, mimeType } = recording;

  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    const stopFixing = fixUnknownDuration(element);
    if (typeof URL.createObjectURL !== 'function') return stopFixing;
    const url = URL.createObjectURL(new Blob([data], { type: mimeType }));
    element.src = url;
    return () => {
      stopFixing();
      element.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [data, mimeType]);

  return (
    <audio
      ref={audio}
      controls
      preload="metadata"
      aria-label={label ?? t('speaking.yourRecording')}
      className="w-full max-w-full"
    />
  );
}
