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
        className={`inline-flex min-h-9 items-center rounded-xl border px-3 py-1.5 text-sm font-semibold ${
          on
            ? 'border-cobalt bg-cobalt text-white'
            : 'border-line bg-surface text-ink hover:border-cobalt'
        }`}
      >
        {t('vocabulary.addWords')}
      </button>
      {on && <p className="text-sm text-ink/75">{t('vocabulary.addWordsHint')}</p>}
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
              className="rounded text-left underline decoration-cobalt/60 decoration-dotted underline-offset-4 hover:bg-cobalt/10 focus-visible:bg-cobalt/10"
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
      <span key={i} className="rounded bg-cobalt/10 font-semibold">
        {content}
      </span>
    ) : (
      <span key={i}>{content}</span>
    );
  });
  return <>{rendered}</>;
}
