import { describe, expect, it } from 'vitest';

/**
 * The redesign replaced Tailwind's default `indigo` and `slate` palettes with the app's tokens
 * (cobalt, ink, canvas, line…). This keeps them from coming back in any component.
 */

// Every component in src, as text (tests are left out: they may name a class on purpose).
const SOURCES = import.meta.glob<string>(['/src/**/*.tsx', '!/src/**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Class-like words that use the indigo or slate palette (`bg-indigo-600`, `hover:text-slate-700`). */
function legacyClasses(source: string): string[] {
  return source.split(/[\s"'`{}()]+/).filter((word) => /(?:^|[:-])(?:indigo|slate)-/.test(word));
}

describe('legacy colours', () => {
  it('finds indigo and slate classes, but not words that only contain them', () => {
    expect(
      legacyClasses('<p className="bg-indigo-600 hover:text-slate-700 -translate-x-1/2 p-2">'),
    ).toEqual(['bg-indigo-600', 'hover:text-slate-700']);
  });

  it('reads the components', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(20);
  });

  it('no component uses the indigo or slate palettes', () => {
    const found = Object.entries(SOURCES).flatMap(([file, source]) =>
      legacyClasses(source).map((cls) => `${file}: ${cls}`),
    );
    expect(found, `Use the design tokens instead of:\n${found.join('\n')}`).toEqual([]);
  });
});
