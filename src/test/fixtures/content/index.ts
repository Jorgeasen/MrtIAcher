// Original, tiny fixtures (not exam content) used by the content tests.
// Keys follow the layout of the real catalog: /content/<level>/<activity>/<id>.json
const modules = import.meta.glob('./b1/*/*.json', { eager: true, import: 'default' });

export const fixtureFiles: Record<string, unknown> = Object.fromEntries(
  Object.entries(modules).map(([path, data]) => [path.replace(/^\./, '/content'), data]),
);

export const FIXTURE_IDS = [
  'b1-reading-matching-0001',
  'b1-reading-gapped-text-0001',
  'b1-reading-multiple-choice-0001',
  'b1-listening-matching-0002',
  'b1-listening-matching-0003',
  'b1-listening-sentence-completion-0001',
] as const;

/** A deep copy of a fixture, ready to be mutated by a test. */
export function fixtureTask(id: string): Record<string, unknown> {
  const entry = Object.entries(fixtureFiles).find(([path]) => path.endsWith(`/${id}.json`));
  if (!entry) throw new Error(`no fixture ${id}`);
  return structuredClone(entry[1]) as Record<string, unknown>;
}
