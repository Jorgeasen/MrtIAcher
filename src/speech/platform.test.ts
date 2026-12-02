import { afterEach, expect, it, vi } from 'vitest';
import { defaultSpeakingCapture, isAndroid } from './platform';

const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('recognises Android from the user agent', () => {
  expect(isAndroid(ANDROID)).toBe(true);
  expect(isAndroid(DESKTOP)).toBe(false);
});

it('records only on Android and does both elsewhere by default', () => {
  expect(defaultSpeakingCapture(ANDROID)).toBe('record');
  expect(defaultSpeakingCapture(DESKTOP)).toBe('both');
});

it("reads the browser's user agent when none is given", () => {
  vi.stubGlobal('navigator', { userAgent: ANDROID });
  expect(isAndroid()).toBe(true);
  expect(defaultSpeakingCapture()).toBe('record');
  vi.stubGlobal('navigator', undefined);
  expect(isAndroid()).toBe(false);
});
