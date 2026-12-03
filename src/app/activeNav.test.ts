import { expect, it } from 'vitest';
import { activeNav } from './activeNav';

it.each([
  ['/practice', '/practice'],
  ['/reading', '/practice'],
  ['/reading/practice/x', '/practice'],
  ['/reading/practice/x/review/a1', '/practice'],
  ['/listening/section', '/practice'],
  ['/writing/attempt/w1', '/practice'],
  ['/speaking/section', '/practice'],
  ['/mediation', '/practice'],
  ['/mock', '/mock'],
  ['/mock/abc', '/mock'],
  ['/mock/abc/step/2', '/mock'],
  ['/vocabulary', '/vocabulary'],
  ['/vocabulary/review', '/vocabulary'],
  ['/progress', '/progress'],
  ['/settings', ''],
  ['/', '/'],
  ['/nope', '/'],
  ['/readingx', '/'],
])('%s marks %s', (pathname, expected) => {
  expect(activeNav(pathname)).toBe(expected);
});
