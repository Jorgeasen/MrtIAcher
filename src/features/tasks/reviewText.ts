import type { TaskContent } from '../../content/taskContent';

/** A run of a paragraph; `filled` marks the correct sentence put into a gap. */
export interface TextSegment {
  text: string;
  filled: boolean;
}

export interface ReviewText {
  title?: string;
  paragraphs: TextSegment[][];
}

const GAP_MARKER = /\{\{gap:([^}]*)\}\}/g;

/**
 * The reading text as the review shows it: gapped texts with each gap filled with its correct
 * candidate. Undefined for listening and for matching without a stimulus (its items are the
 * paragraphs and the review shows them with the items).
 */
export function readingText(task: TaskContent): ReviewText | undefined {
  const { stimulus } = task;
  if (stimulus?.kind !== 'text') return undefined;
  const fill = (gapId: string): string | undefined => {
    if (task.type !== 'gapped-text') return undefined;
    const answer = task.items.find((i) => i.id === gapId)?.answer;
    return task.candidates.find((c) => c.id === answer)?.text;
  };
  const paragraphs = stimulus.paragraphs.map((p) => {
    const segments: TextSegment[] = [];
    let last = 0;
    for (const match of p.text.matchAll(GAP_MARKER)) {
      if (match.index > last)
        segments.push({ text: p.text.slice(last, match.index), filled: false });
      const text = fill(match[1] ?? '');
      if (text) segments.push({ text, filled: true });
      last = match.index + match[0].length;
    }
    if (last < p.text.length) segments.push({ text: p.text.slice(last), filled: false });
    return segments;
  });
  return { ...(stimulus.title ? { title: stimulus.title } : {}), paragraphs };
}

/** Plain text as a single segment. */
export function segmentsOf(text: string): TextSegment[] {
  return [{ text, filled: false }];
}
