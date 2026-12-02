import { expect, it } from 'vitest';
import { fillGap } from './vocabData';

it('fills every gap of an example with the answer', () => {
  expect(fillGap('The ___ was old, but the ___ was right.', 'map')).toBe(
    'The map was old, but the map was right.',
  );
});
