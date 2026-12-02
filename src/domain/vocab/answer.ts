/** Lower case, collapsed spaces and every apostrophe-like character turned into `'`. */
function normalise(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[‘’ʼ`´]/g, "'")
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** True when the typed text matches one of the accepted answers (case/space/apostrophe-insensitive). */
export function checkTypedAnswer(input: string, answers: readonly string[]): boolean {
  const typed = normalise(input);
  if (typed === '') return false;
  return answers.some((answer) => normalise(answer) === typed);
}

/** Epoch ms of the device's local midnight that starts the day containing `now`. */
export function startOfLocalDay(now: number): number {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}
