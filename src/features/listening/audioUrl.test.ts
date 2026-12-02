import { expect, it } from 'vitest';
import { audioUrl } from './audioUrl';

it('versions the recording URL with the first 8 characters of its script hash', () => {
  const url = audioUrl('content-audio/b1/x.opus', 'abcdef1234');
  expect(url.endsWith('content-audio/b1/x.opus?v=abcdef12')).toBe(true);
  expect(url.startsWith(import.meta.env.BASE_URL)).toBe(true);
});

it('gives a different URL when the script hash changes', () => {
  expect(audioUrl('content-audio/b1/x.opus', '11111111aaaa')).not.toBe(
    audioUrl('content-audio/b1/x.opus', '22222222aaaa'),
  );
});
