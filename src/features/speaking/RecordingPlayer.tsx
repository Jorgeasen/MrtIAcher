import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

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
    if (!element || typeof URL.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(new Blob([data], { type: mimeType }));
    element.src = url;
    return () => {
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
