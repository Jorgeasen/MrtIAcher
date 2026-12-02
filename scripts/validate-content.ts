import { join, resolve } from 'node:path';
import { validateContent } from './lib/validateContent.ts';

const root = join(import.meta.dirname, '..');
// Overridable (CLI args or env) so that failure demos can run on a copy of the content.
const contentDir = resolve(process.argv[2] ?? process.env.CONTENT_DIR ?? join(root, 'content'));
const publicDir = resolve(process.argv[3] ?? process.env.PUBLIC_DIR ?? join(root, 'public'));

const { errors, examSpecs, taskFiles, rubrics, connectors, decks } = validateContent({
  contentDir,
  publicDir,
});
if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(
  `validate:content OK (${examSpecs} exam specs, ${taskFiles} task files, ${rubrics} rubrics, ${connectors} connector lists, ${decks} vocabulary decks)`,
);
