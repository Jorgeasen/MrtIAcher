import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchAudio } from './audioUrl';

function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Audio con controles propios y contador de escuchas (una por cada vez que llega al final). */
export function PracticePlayer({
  src,
  durationSeconds,
  examPlays,
  plays: initialPlays = 0,
  onPlaysChange,
  showCounter = true,
}: {
  src: string;
  durationSeconds: number;
  examPlays?: number;
  plays?: number;
  onPlaysChange?: (plays: number) => void;
  showCounter?: boolean;
}) {
  const { t } = useTranslation();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [plays, setPlays] = useState(initialPlays);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(durationSeconds);

  // Pre-warm the offline cache: the <audio> element only sends Range requests.
  useEffect(() => {
    fetchAudio(src).catch(() => undefined);
  }, [src]);

  function toggle() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      Promise.resolve(el.play()).catch((error: unknown) => {
        // A play() interrupted by pause() or a new load() is not a failure.
        if ((error as { name?: string } | null)?.name !== 'AbortError') setFailed(true);
      });
    }
  }

  function seek(value: number) {
    const el = audioRef.current;
    if (el) el.currentTime = value;
    setPosition(value);
  }

  function retry() {
    setFailed(false);
    setPlaying(false);
    audioRef.current?.load();
  }

  function ended() {
    const next = plays + 1;
    setPlays(next);
    setPlaying(false);
    setPosition(0);
    onPlaysChange?.(next);
  }

  return (
    <section
      aria-label={t('player.audio')}
      className="space-y-2 rounded border border-slate-200 bg-white p-3"
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={ended}
        onError={() => {
          setFailed(true);
          setPlaying(false);
        }}
        onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
        }}
      />
      {failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-red-700">{t('player.unavailable')}</p>
          <button
            type="button"
            onClick={retry}
            className="rounded border border-slate-300 px-3 py-1 text-sm"
          >
            {t('player.retry')}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggle}
            className="rounded bg-indigo-600 px-3 py-1 text-sm text-white"
          >
            {playing ? t('player.pause') : t('player.play')}
          </button>
          <input
            type="range"
            aria-label={t('player.position')}
            className="min-w-0 flex-1"
            min={0}
            max={duration}
            step={0.1}
            value={Math.min(position, duration)}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <span className="text-xs text-slate-600 tabular-nums">
            {clock(position)} / {clock(duration)}
          </span>
        </div>
      )}
      {showCounter && (
        <p className="text-sm text-slate-700">
          {examPlays === undefined
            ? t('player.playedNoExam', { count: plays })
            : t('player.played', { count: plays, exam: examPlays })}
        </p>
      )}
    </section>
  );
}
