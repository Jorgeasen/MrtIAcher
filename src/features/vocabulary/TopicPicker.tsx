import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DeckSummary } from '../../content/vocabulary';
import { Button } from '../../ui/Button';

/** First visit: the learner chooses the topics to learn (none are active by default). */
export function TopicPicker({
  decks,
  onSave,
}: {
  decks: readonly Pick<DeckSummary, 'id' | 'topic' | 'title' | 'wordCount'>[];
  /** Resolves false when the choice could not be saved. */
  onSave: (topics: string[]) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  function toggle(topic: string, on: boolean) {
    setChosen((previous) =>
      on ? [...previous, topic] : previous.filter((other) => other !== topic),
    );
  }

  async function save() {
    setSaving(true);
    setFailed(false);
    // Keep the deck order, whatever the order of the taps.
    const ok = await onSave(decks.map((d) => d.topic).filter((topic) => chosen.includes(topic)));
    setSaving(false);
    if (!ok) setFailed(true);
  }

  return (
    <section aria-labelledby="topic-picker" className="space-y-3">
      <h2 id="topic-picker" className="text-lg leading-snug font-extrabold">
        {t('vocabulary.pickerTitle')}
      </h2>
      <p className="text-sm text-ink/75">{t('vocabulary.pickerHint')}</p>
      <ul className="space-y-2">
        {decks.map((deck) => (
          <li key={deck.id}>
            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-surface p-3">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-cobalt"
                checked={chosen.includes(deck.topic)}
                onChange={(e) => toggle(deck.topic, e.target.checked)}
              />
              <span className="min-w-0 break-words">
                <span className="font-semibold">{deck.title}</span>{' '}
                <span className="text-sm text-ink/75">
                  ({t('vocabulary.topicWords', { count: deck.wordCount })})
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <Button disabled={chosen.length === 0 || saving} onClick={() => void save()}>
        {t('vocabulary.pickerStart')}
      </Button>
      {failed && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {t('vocabulary.saveError')}
        </p>
      )}
    </section>
  );
}
