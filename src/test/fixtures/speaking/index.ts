// Original, tiny speaking and oral-mediation fixtures (not exam content). Keys follow the catalog
// layout: /content/<level>/<speaking|mediation>/<id>.json
const modules = import.meta.glob('./b1/*/*.json', { eager: true, import: 'default' });

export const speakingFixtureFiles: Record<string, unknown> = Object.fromEntries(
  Object.entries(modules).map(([path, data]) => [path.replace(/^\./, '/content'), data]),
);

/** A deep copy of a speaking fixture, ready to be mutated by a test. */
export function speakingFixture(id: string): Record<string, unknown> {
  const entry = Object.entries(speakingFixtureFiles).find(([path]) => path.endsWith(`/${id}.json`));
  if (!entry) throw new Error(`no speaking fixture ${id}`);
  return structuredClone(entry[1]) as Record<string, unknown>;
}
