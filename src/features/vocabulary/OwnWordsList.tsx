import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useRepositories } from '../../data/RepositoryProvider';
import type { OwnWord } from '../../data/vocab';
import { Button } from '../../ui/Button';
import { FIELD_BASE_CLASS } from '../../ui/fieldClass';
import { DiscardButton } from '../writing/WritingChrome';

function OwnWordItem({ word, onChanged }: { word: OwnWord; onChanged: () => void }) {
  const { t } = useTranslation();
  const { vocab } = useRepositories();
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [translation, setTranslation] = useState(word.translation);
  const [definition, setDefinition] = useState(word.definition ?? '');
  const [problem, setProblem] = useState<'required' | 'save' | undefined>();

  function startEditing() {
    setTranslation(word.translation);
    setDefinition(word.definition ?? '');
    setProblem(undefined);
    setEditing(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const cleanTranslation = translation.trim();
    if (cleanTranslation === '') {
      setProblem('required');
      return;
    }
    const cleanDefinition = definition.trim();
    const next: OwnWord = { ...word, translation: cleanTranslation };
    if (cleanDefinition) next.definition = cleanDefinition;
    else delete next.definition;
    try {
      await vocab.saveOwnWord(next);
    } catch (error) {
      console.error('Could not save the word', error);
      setProblem('save');
      return;
    }
    setProblem(undefined);
    setEditing(false);
    onChanged();
  }

  async function remove() {
    try {
      await vocab.deleteOwnWord(word.id);
    } catch (error) {
      console.error('Could not delete the word', error);
      setProblem('save');
      return;
    }
    onChanged();
  }

  return (
    <li className="space-y-2 rounded-xl border border-line bg-surface p-3">
      {editing ? (
        <form className="space-y-2" onSubmit={(e) => void save(e)}>
          <p className="font-extrabold break-words" lang="en">
            {word.word}
          </p>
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
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="secondary" size="sm">
              {t('vocabulary.save')}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setEditing(false)}>
              {t('vocabulary.cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="min-w-0 break-words">
            <p className="font-extrabold" lang="en">
              {word.word}
            </p>
            <p lang="es">{word.translation}</p>
            {word.definition && (
              <p className="text-sm text-ink/75" lang="en">
                {word.definition}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={startEditing}>
              {t('vocabulary.edit')}
            </Button>
            <DiscardButton
              onConfirm={() => void remove()}
              confirmKey="vocabulary.deleteConfirm"
              yesKey="vocabulary.deleteYes"
              noKey="vocabulary.deleteNo"
            >
              {t('vocabulary.delete')}
            </DiscardButton>
          </div>
        </>
      )}
      {problem && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {problem === 'required' ? t('vocabulary.translationRequired') : t('vocabulary.saveError')}
        </p>
      )}
    </li>
  );
}

/** The learner's own words of the level, with edit and delete (after a confirmation). */
export function OwnWordsList({
  words,
  onChanged,
}: {
  words: readonly OwnWord[];
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="own-words" className="space-y-2">
      <h2 id="own-words" className="text-lg leading-snug font-extrabold">
        {t('vocabulary.ownWordsTitle')}
      </h2>
      {words.length === 0 ? (
        <p className="text-sm text-ink/75">{t('vocabulary.noOwnWords')}</p>
      ) : (
        <ul aria-labelledby="own-words" className="space-y-2">
          {words.map((word) => (
            <OwnWordItem key={word.id} word={word} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </section>
  );
}
