import { describe, expect, it } from 'vitest';

/**
 * The redesign replaced Tailwind's default palettes with the app's tokens (cobalt, ink, canvas,
 * line, the skill colours and the state colours). This keeps them from coming back anywhere in src.
 */

// Every source file in src, as text (tests are left out: they may name a class on purpose).
const SOURCES = import.meta.glob<string>(['/src/**/*.{ts,tsx,css}', '!/src/**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const PALETTES = [
  'gray',
  'zinc',
  'neutral',
  'stone',
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
  'slate',
];

// A palette name with a shade, at the start of a word or after a variant (`:`) or a utility (`-`).
const LEGACY = new RegExp(`(?:^|[:-])(?:${PALETTES.join('|')})-(?:50|[1-9]00|950)(?![0-9])`);

/** Class-like words that use a default palette (`bg-indigo-600`, `hover:text-slate-700/50`). */
function legacyClasses(source: string): string[] {
  return source.split(/[\s"'`{}()]+/).filter((word) => LEGACY.test(word));
}

describe('legacy colours', () => {
  it('finds default palette classes, but not words that only contain a palette name', () => {
    expect(
      legacyClasses(
        '<p className="bg-indigo-600 hover:text-slate-700 border-red-300/50 -translate-x-1/2 bg-skill-reading text-ink/75 p-2">',
      ),
    ).toEqual(['bg-indigo-600', 'hover:text-slate-700', 'border-red-300/50']);
  });

  it('reads the components, the modules and the stylesheets', () => {
    const files = Object.keys(SOURCES);
    expect(files.some((file) => file.endsWith('.tsx'))).toBe(true);
    expect(files.some((file) => file.endsWith('.ts'))).toBe(true);
    expect(files).toContain('/src/index.css');
    expect(files.some((file) => /\.test\.tsx?$/.test(file))).toBe(false);
  });

  it('no source file uses a default Tailwind palette', () => {
    const found = Object.entries(SOURCES).flatMap(([file, source]) =>
      legacyClasses(source).map((cls) => `${file}: ${cls}`),
    );
    expect(found, `Use the design tokens instead of:\n${found.join('\n')}`).toEqual([]);
  });
});
