import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { examSpecSchema } from '../src/content/examSpec.ts';

const dir = join(import.meta.dirname, '..', 'content', 'exam-specs');
const files = readdirSync(dir)
  .filter((name) => name.endsWith('.json'))
  .sort();

const errors: string[] = [];
for (const file of files) {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(join(dir, file), 'utf8'));
  } catch (error) {
    errors.push(
      `${file}: (invalid JSON) — ${error instanceof Error ? error.message : String(error)}`,
    );
    continue;
  }
  const result = examSpecSchema.safeParse(data);
  if (!result.success) {
    for (const issue of result.error.issues) {
      errors.push(`${file}: ${issue.path.join('.') || '(root)'} — ${issue.message}`);
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`validate:content OK (${files.length} files)`);
