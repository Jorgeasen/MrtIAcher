import type { SpeakingCapture } from '../data/settings';

function userAgent(): string {
  return typeof navigator === 'undefined' ? '' : (navigator.userAgent ?? '');
}

/** Android: its browsers cannot record and transcribe with the microphone at the same time. */
export function isAndroid(agent: string = userAgent()): boolean {
  return /Android/i.test(agent);
}

/** Capture choice before the learner makes one: record only on Android, both elsewhere. */
export function defaultSpeakingCapture(agent: string = userAgent()): SpeakingCapture {
  return isAndroid(agent) ? 'record' : 'both';
}
