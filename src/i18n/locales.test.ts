import { expect, it } from 'vitest';
import { NAV_ITEMS } from '../app/routes';
import { CRITERION_IDS } from '../domain/grading';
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

function values(obj: Record<string, unknown>): string[] {
  return Object.values(obj).flatMap((v) =>
    typeof v === 'object' && v !== null ? values(v as Record<string, unknown>) : [String(v)],
  );
}

it('no locale value contains the U+FFFD replacement character', () => {
  for (const [name, locale] of Object.entries({ en, es })) {
    const broken = values(locale).filter((v) => v.includes('\uFFFD'));
    expect(broken, `${name} has corrupted strings`).toEqual([]);
  }
});

it('the Spanish update string is spelled correctly', () => {
  expect(es.update.newVersion).toBe('Nueva versión');
});

it('every criterion id has a name in both locales', () => {
  for (const id of CRITERION_IDS) {
    expect(flatten(en)).toContain(`criteria.${id}`);
    expect(flatten(es)).toContain(`criteria.${id}`);
  }
  expect(es.criteria.accuracy).toBe('Corrección');
  expect(en.criteria.range).toBe('Range and variety');
});
