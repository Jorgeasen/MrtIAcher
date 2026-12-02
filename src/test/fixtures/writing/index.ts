// Original, tiny writing fixtures (not exam content). Kept apart from ../content so that the objective
// fixtures stay as they are. Keys follow the catalog layout: /content/<level>/writing/<id>.json
const modules = import.meta.glob('./b1/*/*.json', { eager: true, import: 'default' });

export const writingFixtureFiles: Record<string, unknown> = Object.fromEntries(
  Object.entries(modules).map(([path, data]) => [path.replace(/^\./, '/content'), data]),
);

/** A deep copy of a writing fixture, ready to be mutated by a test. */
export function writingFixture(id: string): Record<string, unknown> {
  const entry = Object.entries(writingFixtureFiles).find(([path]) => path.endsWith(`/${id}.json`));
  if (!entry) throw new Error(`no writing fixture ${id}`);
  return structuredClone(entry[1]) as Record<string, unknown>;
}
