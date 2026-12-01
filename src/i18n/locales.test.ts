import { expect, it } from 'vitest';
import { NAV_ITEMS } from '../app/routes';
import en from './locales/en.json';
import es from './locales/es.json';

function flatten(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null
      ? flatten(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

it('en and es define the same keys', () => {
  expect(flatten(es).sort()).toEqual(flatten(en).sort());
});

it('every nav labelKey exists in both locales', () => {
  const enKeys = flatten(en);
  const esKeys = flatten(es);
  for (const item of NAV_ITEMS) {
    expect(enKeys).toContain(item.labelKey);
    expect(esKeys).toContain(item.labelKey);
  }
});
