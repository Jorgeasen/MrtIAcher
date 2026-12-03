import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useVocabulary } from '../../content/VocabularyProvider';
import { LoadError } from '../../ui/LoadError';
import { OwnWordsList } from './OwnWordsList';
import { TopicPicker } from './TopicPicker';
import { useVocabOverview } from './useVocabOverview';
import { activeTopicsOf, learnedCount, ownWordsOf } from './vocabData';

/**
 * Vocabulary home: the first visit asks for the topics; afterwards it shows the cards for today,
 * the topics of the level (switch and progress) and the learner's own words.
 */
export function VocabularyHome() {
  const { t } = useTranslation();
  const { settings, loaded, error: settingsError, update } = useSettings();
  const vocabulary = useVocabulary();
  const { data, error: dataError, dueCount, reload, decks: loadedDecks } = useVocabOverview();
  const [saveFailed, setSaveFailed] = useState(false);

  const level = settings.targetLevel;
  // The index lists the topics at once; learned counts need the deck bodies (loadedDecks).
  const decks = vocabulary.listDecks(level);
  const active = activeTopicsOf(settings.vocab, level);

  async function saveTopics(topics: string[]): Promise<boolean> {
    const ok = await update({
      vocab: { activeTopics: { ...settings.vocab.activeTopics, [level]: topics } },
    });
    setSaveFailed(!ok);
    return ok;
  }

  function toggle(topic: string, on: boolean) {
    const chosen = new Set(active ?? []);
    if (on) chosen.add(topic);
    else chosen.delete(topic);
    // Deck order, each topic once.
    const ordered = [...new Set(decks.map((d) => d.topic))].filter((x) => chosen.has(x));
    void saveTopics(ordered);
  }

  let body;
  if (dataError || settingsError) {
    // With unreadable settings the topics shown would be the defaults: saving them could
    // overwrite the stored choice, so nothing is offered.
    body = (
      <p role="alert" className="text-red-700">
        {dataError ? t('vocabulary.loadError') : t('vocabulary.settingsError')}
      </p>
    );
  } else if (!loaded || !data) {
    body = <p>{t('vocabulary.loading')}</p>;
  } else if (active === undefined && decks.length > 0) {
    body = <TopicPicker decks={decks} onSave={saveTopics} />;
  } else if (loadedDecks.status === 'error') {
    body = <LoadError onRetry={loadedDecks.retry} />;
  } else if (loadedDecks.status === 'loading') {
    body = <p>{t('vocabulary.loading')}</p>;
  } else {
    const count = dueCount ?? 0;
    body = (
      <>
        <section className="space-y-2 rounded border border-slate-200 bg-white p-4">
          <p className="text-lg font-semibold">{t('vocabulary.dueCount', { count })}</p>
          {count > 0 && (
            <Link
              to="/vocabulary/review"
              className="inline-block rounded bg-indigo-600 px-4 py-2 text-white"
            >
              {t('vocabulary.reviewToday')}
            </Link>
          )}
        </section>
        <section aria-labelledby="topics" className="space-y-2">
          <h2 id="topics" className="text-lg font-semibold">
            {t('vocabulary.topicsTitle')}
          </h2>
          {decks.length === 0 ? (
            <p className="text-sm text-slate-600">{t('vocabulary.noTopics')}</p>
          ) : (
            <ul className="space-y-2">
              {loadedDecks.decks.map((deck) => (
                <li key={deck.id}>
                  <label className="flex items-center gap-3 rounded border border-slate-200 bg-white p-3">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0"
                      checked={active?.includes(deck.topic) ?? false}
                      onChange={(e) => toggle(deck.topic, e.target.checked)}
                    />
                    <span className="min-w-0 flex-1 font-medium break-words">{deck.title}</span>
                    <span className="shrink-0 text-sm text-slate-600">
                      {t('vocabulary.learned', {
                        learned: learnedCount(deck, data.cards),
                        total: deck.words.length,
                      })}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {saveFailed && (
            <p role="alert" className="text-sm text-red-700">
              {t('vocabulary.saveError')}
            </p>
          )}
        </section>
        <OwnWordsList words={ownWordsOf(data.ownWords, level)} onChanged={reload} />
      </>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.vocabulary')}</h1>
      {body}
    </div>
  );
}
