import { expect, it } from 'vitest';
import { resolveInitialLanguage } from './resolveInitialLanguage';

it('maps a regional browser language to its prefix', () => {
  expect(resolveInitialLanguage(null, ['es-ES', 'en'])).toBe('es');
});
it('falls back to en when no browser language is supported', () => {
  expect(resolveInitialLanguage(null, ['fr-FR', 'de'])).toBe('en');
});
it('prefers the stored value', () => {
  expect(resolveInitialLanguage('en', ['es-ES'])).toBe('en');
});
it('falls back to en with no browser languages', () => {
  expect(resolveInitialLanguage(null, [])).toBe('en');
});
