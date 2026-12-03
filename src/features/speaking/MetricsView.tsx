import { useTranslation } from 'react-i18next';
import type { SpeakingMetrics } from '../../domain/speakingMetrics';
import { Card } from '../../ui/Card';

/**
 * Speaking metrics. Words, speed and connectors come from the transcript, so they are shown only
 * with one; long pauses come from the recording's audio, so they are shown only with one.
 */
export function MetricsView({
  metrics,
  transcribed,
  recorded,
}: {
  metrics: SpeakingMetrics;
  transcribed: boolean;
  recorded: boolean;
}) {
  const { t } = useTranslation();
  if (!transcribed && !recorded) return null;
  const list = (items: string[]) =>
    items.length > 0 ? items.join(', ') : t('speaking.metrics.none');
  return (
    <Card as="section" aria-labelledby="speaking-metrics" className="space-y-1 text-sm">
      <h2 id="speaking-metrics" className="text-lg font-extrabold">
        {t('speaking.metrics.title')}
      </h2>
      <ul className="space-y-1">
        {transcribed && (
          <>
            <li>{t('speaking.metrics.words', { count: metrics.words })}</li>
            <li>{t('speaking.metrics.wordsPerMinute', { count: metrics.wordsPerMinute })}</li>
          </>
        )}
        {recorded && metrics.longPauses !== undefined && (
          <li>{t('speaking.metrics.longPauses', { count: metrics.longPauses })}</li>
        )}
        {transcribed && (
          <>
            <li>{t('speaking.metrics.connectorsUsed', { list: list(metrics.connectorsUsed) })}</li>
            <li>
              {t('speaking.metrics.connectorsMissing', { list: list(metrics.connectorsMissing) })}
            </li>
          </>
        )}
      </ul>
    </Card>
  );
}
