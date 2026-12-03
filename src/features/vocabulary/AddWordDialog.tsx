import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useDecks } from '../../content/useTaskContent';
import { matchDeckWord, type DeckWord } from '../../content/vocabulary';
import { lemmaCandidates } from '../../domain/lemma';
import type { ObjectiveActivity } from '../../domain/types';
import { useRepositories } from '../../data/RepositoryProvider';
import { newOwnWordId, type OwnWord } from '../../data/vocab';
import { newFsrsState } from '../../domain/vocab/fsrs';
import type { VocabCard } from '../../domain/vocab/types';
import { Button } from '../../ui/Button';
import { FIELD_BASE_CLASS } from '../../ui/fieldClass';
import type { PickedWord } from './WordPicker';

type Status = 'loading' | 'ready' | 'already' | 'added' | 'loadError';
type Problem = 'wordRequired' | 'translationRequired' | 'save';

const PROBLEM_KEYS: Record<Problem, string> = {
  wordRequired: 'vocabulary.wordRequired',
  translationRequired: 'vocabulary.translationRequired',
  save: 'vocabulary.saveError',
};

function recogniseCard(wordId: string, source: VocabCard['source'], now: number): VocabCard {
  return {
    id: crypto.randomUUID(),
    wordId,
    kind: 'recognise',
    source,
    addedByUser: true,
    fsrs: newFsrsState(now),
    createdAt: now,
  };
}

const sameForm = (a: string | undefined, b: string) => a?.trim().toLowerCase() === b;

/**
 * Modal sheet shown after tapping a word in a review: a deck word of the learner's level is added
 * to the reviews; any other word becomes an own word (translation required). Either way only the
 * recognise card is created now; the produce card unlocks later.
 *
 * The lookup uses the decks of the learner's target level (`settings.targetLevel`), not the
 * task's level, so the card falls inside that level's daily session. A word that is only in a
 * deck of another level (e.g. a B2 word tapped by a B1 learner) becomes an own word.
 *
 * It is a native `<dialog>` opened with `showModal()`: focus stays inside, the page behind is
 * inert and Escape closes it; the caller gives focus back to the tapped word on `onClose`.
 */
export function AddWordDialog({
  pick,
  task,
  onClose,
}: {
  pick: PickedWord;
  task: { id: string; activity: ObjectiveActivity };
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { vocab } = useRepositories();
  const { settings, loaded } = useSettings();
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const level = settings.targetLevel;
  // The decks load on demand; until they are ready the dialog says it is loading.
  const decks = useDecks(level);
  const decksReady = loaded && decks.status === 'ready';
  const deckWords = useMemo(() => decks.decks.flatMap((d) => d.words), [decks.decks]);
  // Set when the base form the learner confirms turns out to be a deck word.
  const [confirmedDeckWord, setConfirmedDeckWord] = useState<DeckWord | undefined>();
  const deckWord =
    confirmedDeckWord ?? (decksReady ? matchDeckWord(deckWords, pick.surface) : undefined);
  const surface = pick.surface.toLowerCase();

  const [status, setStatus] = useState<Status>('loading');
  const [ownWords, setOwnWords] = useState<OwnWord[]>([]);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const [problem, setProblem] = useState<Problem | undefined>();
  const [word, setWord] = useState(surface);
  const [translation, setTranslation] = useState('');
  const [definition, setDefinition] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    headingRef.current?.focus();
  }, []);

  const close = () => dialogRef.current?.close();

  const deckWordId = deckWord?.id;
  useEffect(() => {
    if (!decksReady) return;
    let active = true;
    Promise.all([vocab.listCards(), vocab.listOwnWords()]).then(
      ([cards, own]) => {
        if (!active) return;
        const mine = own.filter((w) => w.level === level);
        setOwnWords(mine);
        const baseForms = lemmaCandidates(surface);
        const already = deckWordId
          ? cards.some((c) => c.wordId === deckWordId)
          : mine.some(
              (w) =>
                baseForms.some((form) => sameForm(w.word, form)) || sameForm(w.answer, surface),
            );
        setStatus(already ? 'already' : 'ready');
      },
      (error: unknown) => {
        console.error('Could not read the vocabulary', error);
        if (active) setStatus('loadError');
      },
    );
    return () => {
      active = false;
    };
  }, [decksReady, vocab, level, deckWordId, surface]);

  async function addDeckWord() {
    if (!deckWord || saving || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await vocab.saveCard(recogniseCard(deckWord.id, 'deck', Date.now()));
      setProblem(undefined);
      setStatus('added');
    } catch (error) {
      console.error('Could not add the word', error);
      setProblem('save');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  async function saveOwnWord(event: FormEvent) {
    event.preventDefault();
    if (saving || inFlight.current) return;
    const cleanWord = word.trim();
    const cleanTranslation = translation.trim();
    const cleanDefinition = definition.trim();
    if (cleanWord === '' || cleanTranslation === '') {
      setProblem(cleanWord === '' ? 'wordRequired' : 'translationRequired');
      return;
    }
    const deckMatch = matchDeckWord(deckWords, cleanWord);
    if (deckMatch) {
      // The base form is a deck word: offer it (or say it is already in the reviews) instead.
      setProblem(undefined);
      // Until the effect has checked this word's cards, the add button must not be offered.
      setStatus('loading');
      setConfirmedDeckWord(deckMatch);
      return;
    }
    if (ownWords.some((w) => sameForm(w.word, cleanWord.toLowerCase()))) {
      setProblem(undefined);
      setStatus('already');
      return;
    }
    const now = Date.now();
    const own: OwnWord = {
      id: newOwnWordId(),
      level,
      word: cleanWord,
      translation: cleanTranslation,
      ...(cleanDefinition ? { definition: cleanDefinition } : {}),
      ...(pick.example !== undefined ? { example: pick.example } : {}),
      answer: pick.surface,
      createdFrom: { activity: task.activity, taskId: task.id },
      createdAt: now,
    };
    inFlight.current = true;
    setSaving(true);
    try {
      await vocab.saveOwnWord(own);
      try {
        await vocab.saveCard(recogniseCard(own.id, 'own', now));
      } catch (error) {
        await vocab.deleteOwnWord(own.id).catch(() => undefined);
        throw error;
      }
      setProblem(undefined);
      setStatus('added');
    } catch (error) {
      console.error('Could not save the word', error);
      setProblem('save');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const decksFailed = decks.status === 'error';
  const message = decksFailed
    ? t('common.loadError')
    : status === 'loading'
      ? t('vocabulary.loading')
      : status === 'already'
        ? t('vocabulary.alreadyAdded')
        : status === 'added'
          ? t('vocabulary.added')
          : status === 'loadError'
            ? t('vocabulary.loadError')
            : undefined;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85vh] w-full max-w-none overflow-y-auto rounded-t-2xl border-t-4 border-cobalt bg-surface p-4 text-ink pb-[calc(1rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] shadow-raised backdrop:bg-ink/40"
    >
      <div className="mx-auto max-w-xl min-w-0 space-y-3 break-words">
        <h2
          id={`${id}-title`}
          ref={headingRef}
          tabIndex={-1}
          lang="en"
          className="text-xl font-extrabold"
        >
          {deckWord ? deckWord.word : pick.surface}
        </h2>

        {deckWord && (
          <div className="space-y-1">
            <p className="text-sm text-ink/75 italic">
              {t(`vocabulary.pos.${deckWord.partOfSpeech}`)}
            </p>
            <p lang="en">{deckWord.definition}</p>
            <p lang="es">{deckWord.translation}</p>
          </div>
        )}

        {message && <p role="status">{message}</p>}
        {decksFailed && (
          <Button variant="secondary" size="sm" onClick={decks.retry}>
            {t('common.retry')}
          </Button>
        )}

        {status === 'ready' && deckWord && (
          <Button disabled={saving} onClick={() => void addDeckWord()}>
            {t('vocabulary.addToReviews')}
          </Button>
        )}

        {status === 'ready' && !deckWord && (
          <form className="space-y-2" noValidate onSubmit={(e) => void saveOwnWord(e)}>
            <p className="text-sm text-ink/75">{t('vocabulary.notInDecks')}</p>
            {pick.example !== undefined && (
              <div>
                <p className="text-sm font-semibold">{t('vocabulary.sentence')}</p>
                <p lang="en">{pick.example}</p>
              </div>
            )}
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-word`} className="text-sm font-semibold">
                {t('vocabulary.baseForm')}
              </label>
              <input
                id={`${id}-word`}
                type="text"
                lang="en"
                value={word}
                onChange={(e) => setWord(e.target.value)}
                className={`${FIELD_BASE_CLASS} px-3 py-2`}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-translation`} className="text-sm font-semibold">
                {t('vocabulary.translation')}
              </label>
              <input
                id={`${id}-translation`}
                type="text"
                lang="es"
                value={translation}
                onChange={(e) => setTranslation(e.target.value)}
                className={`${FIELD_BASE_CLASS} px-3 py-2`}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-definition`} className="text-sm font-semibold">
                {t('vocabulary.definition')}
              </label>
              <input
                id={`${id}-definition`}
                type="text"
                lang="en"
                value={definition}
                onChange={(e) => setDefinition(e.target.value)}
                className={`${FIELD_BASE_CLASS} px-3 py-2`}
              />
            </div>
            <Button type="submit" disabled={saving}>
              {t('vocabulary.save')}
            </Button>
          </form>
        )}

        {problem && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t(PROBLEM_KEYS[problem])}
          </p>
        )}

        <Button variant="secondary" size="sm" onClick={close}>
          {t('vocabulary.close')}
        </Button>
      </div>
    </dialog>
  );
}
