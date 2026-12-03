import { expect, it } from 'vitest';
import { ACTIVITIES } from '../domain/types';
import { skillTheme } from './skills';

it('gives each skill its background, accent text and strip classes', () => {
  expect(skillTheme('reading')).toEqual({
    bg: 'bg-skill-reading',
    accent: 'text-skill-reading-accent',
    strip: 'bg-skill-reading-accent',
  });
  for (const activity of ACTIVITIES) {
    const theme = skillTheme(activity);
    expect(theme.bg).toBe(`bg-skill-${activity}`);
    expect(theme.accent).toBe(`text-skill-${activity}-accent`);
    expect(theme.strip).toBe(`bg-skill-${activity}-accent`);
  }
});
