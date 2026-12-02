import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { TextSegment } from '../tasks/reviewText';
import { exampleFor, wordPieces } from './wordPicking';

/** A word the learner tapped in an exercise text. */
export interface PickedWord {
  /** The form as it appears in the text ("relied"). */
  surface: string;
  /** Its sentence with that occurrence replaced by `___`; none when the sentence is only the word. */
  example?: string;
  /** The tapped control, to give focus back when the dialog closes. */
  returnFocus: HTMLElement | null;
}

/** One toggle for the whole review: until it is on, the words are plain text (not tab stops). */
export function AddWordsToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1">
      <button
        type="button"
        aria-pressed={on}
        onClick={onToggle}
        className={`rounded border px-3 py-2 text-sm ${
          on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white'
        }`}
      >
        {t('vocabulary.addWords')}
      </button>
      {on && <p className="text-sm text-slate-600">{t('vocabulary.addWordsHint')}</p>}
    </div>
  );
}

/**
 * A paragraph (or dialogue turn) whose words become buttons when `active`. The example sentence
 * is taken from the whole paragraph, so it may cross segments (e.g. a filled gap).
 */
export function PickableText({
  segments,
  active,
  onPick,
}: {
  segments: readonly TextSegment[];
  active: boolean;
  onPick: (word: PickedWord) => void;
}) {
  const full = segments.map((s) => s.text).join('');
  const rendered = segments.map((segment, i) => {
    const start = segments.slice(0, i).reduce((sum, s) => sum + s.text.length, 0);
    const content = active
      ? wordPieces(segment.text, start).map((piece) =>
          piece.isWord ? (
            <button
              key={piece.start}
              type="button"
              lang="en"
              className="rounded text-left underline decoration-indigo-400 decoration-dotted underline-offset-4 hover:bg-indigo-50 focus-visible:bg-indigo-50"
              onClick={(event: MouseEvent<HTMLButtonElement>) => {
                const example = exampleFor(full, piece.start, piece.text.length);
                onPick({
                  surface: piece.text,
                  ...(example !== undefined ? { example } : {}),
                  returnFocus: event.currentTarget,
                });
              }}
            >
              {piece.text}
            </button>
          ) : (
            piece.text
          ),
        )
      : segment.text;
    return segment.filled ? (
      <span key={i} className="rounded bg-indigo-50 font-medium">
        {content}
      </span>
    ) : (
      <span key={i}>{content}</span>
    );
  });
  return <>{rendered}</>;
}
