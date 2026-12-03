import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DeckSummary } from '../../content/vocabulary';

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
      <h2 id="topic-picker" className="text-xl font-semibold">
        {t('vocabulary.pickerTitle')}
      </h2>
      <p className="text-sm text-slate-600">{t('vocabulary.pickerHint')}</p>
      <ul className="space-y-2">
        {decks.map((deck) => (
          <li key={deck.id}>
            <label className="flex items-center gap-3 rounded border border-slate-200 bg-white p-3">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0"
                checked={chosen.includes(deck.topic)}
                onChange={(e) => toggle(deck.topic, e.target.checked)}
              />
              <span className="min-w-0 break-words">
                <span className="font-medium">{deck.title}</span>{' '}
                <span className="text-sm text-slate-600">
                  ({t('vocabulary.topicWords', { count: deck.wordCount })})
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={chosen.length === 0 || saving}
        className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60"
        onClick={() => void save()}
      >
        {t('vocabulary.pickerStart')}
      </button>
      {failed && (
        <p role="alert" className="text-sm text-red-700">
          {t('vocabulary.saveError')}
        </p>
      )}
    </section>
  );
}
