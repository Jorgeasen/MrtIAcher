// One <audio> element for the whole guided listening section. iOS Safari only lets an element play
// from code after it has been started inside a user gesture, so the "Start section" and "Resume"
// clicks unlock this element and the section later reuses it for every automatic play.
let element: HTMLAudioElement | undefined;

// 0.1 s of silence (8 kHz, 8-bit mono WAV): what the unlock plays; the section sets the recording after.
const SILENCE =
  'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgIA=';

export function sharedAudio(): HTMLAudioElement {
  element ??= new Audio();
  return element;
}

/** Whether the element holds the unlock's silent source (recordings are never `data:` URIs). */
export function hasUnlockSource(el: HTMLMediaElement): boolean {
  return (el.getAttribute('src') ?? '').startsWith('data:');
}

/** Call synchronously from a click handler: plays and immediately pauses the shared element.
 * It leaves a silent source behind, so the caller must set the recording afterwards. */
export function unlockAudio(): void {
  const el = sharedAudio();
  el.setAttribute('src', SILENCE);
  try {
    const started: unknown = el.play();
    el.pause();
    // pause() rejects the pending play() with an AbortError: expected, not a failure.
    if (started instanceof Promise) started.catch(() => undefined);
  } catch {
    // Unlocking is best effort.
  }
}
