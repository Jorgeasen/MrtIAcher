import { expect, it } from 'vitest';
import { buildWordLevels } from './cefrWordlist.ts';

const csv = `headword,pos,CEFR,CoreInventory 1,CoreInventory 2,Threshold
a,determiner,A1,,,
analyze/analyse,verb,B2,,,
according to,preposition,A2,,,
run,verb,A1,,,
run,noun,B1,,,
all right,adjective,B1,,,
right,adjective,A2,,,
`;

it('splits variants and multiword entries, keeping the lowest level per word', () => {
  const levels = buildWordLevels(csv);
  expect(levels.A1.split(' ')).toEqual(expect.arrayContaining(['a', 'run']));
  expect(levels.A2.split(' ')).toEqual(expect.arrayContaining(['according', 'to', 'right']));
  expect(levels.B2.split(' ')).toEqual(expect.arrayContaining(['analyze', 'analyse']));
  expect(levels.B1.split(' ')).toContain('all');
  expect(levels.B1.split(' ')).not.toContain('run');
  expect(levels.B1.split(' ')).not.toContain('right');
});
