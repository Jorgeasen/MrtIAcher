import { BLANK } from '../../content/taskContent';

/** A word of a text, or the text between two words; `start` is its offset in the whole text. */
export interface WordPiece {
  text: string;
  start: number;
  isWord: boolean;
}

/** Letters, with inner apostrophes ("didn't", "it’s"); the same words `tokenize` counts. */
const WORD = /\p{L}+(?:['’]\p{L}+)*/gu;

/** Splits `text` into words and the text between them. `offset` is added to every `start`. */
export function wordPieces(text: string, offset = 0): WordPiece[] {
  const pieces: WordPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(WORD)) {
    const index = match.index;
    if (index > last)
      pieces.push({ text: text.slice(last, index), start: offset + last, isWord: false });
    pieces.push({ text: match[0], start: offset + index, isWord: true });
    last = index + match[0].length;
  }
  if (last < text.length)
    pieces.push({ text: text.slice(last), start: offset + last, isWord: false });
  return pieces;
}

/** Sentence ends: terminal punctuation (with closing quotes) before a space or the end, or a new line. */
const BREAK = /[.!?]+["'”’)]*(?=\s|$)|\n/g;
const ABBREVIATION = /\b(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|etc|e\.g|i\.e|vs)$/i;

/**
 * The sentence of `text` that holds the word at [start, start + length), with every whole-word
 * occurrence of that form (any case) replaced by `___`, so a repeated word does not give the
 * answer away; undefined when the sentence has no other word (it would not make a card).
 */
export function exampleFor(text: string, start: number, length: number): string | undefined {
  const end = start + length;
  const form = text.slice(start, end).toLowerCase();
  let from = 0;
  let to = text.length;
  for (const match of text.matchAll(BREAK)) {
    const index = match.index;
    if (match[0].startsWith('.') && ABBREVIATION.test(text.slice(0, index))) continue;
    const breakEnd = index + match[0].length;
    if (breakEnd <= start) from = breakEnd;
    else if (index >= end) {
      to = breakEnd;
      break;
    }
  }
  const pieces = wordPieces(text.slice(from, to).trim());
  const others = pieces.filter((p) => p.isWord && p.text.toLowerCase() !== form);
  if (others.length === 0) return undefined;
  return pieces.map((p) => (p.isWord && p.text.toLowerCase() === form ? BLANK : p.text)).join('');
}
