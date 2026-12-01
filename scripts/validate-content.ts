import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { examSpecSchema } from '../src/content/examSpec.ts';
import { LEVELS } from '../src/domain/types.ts';

const dir = join(import.meta.dirname, '..', 'content', 'exam-specs');
const files = readdirSync(dir)
  .filter((name) => name.endsWith('.json'))
  .sort();

const errors: string[] = [];
if (files.length === 0) errors.push('content/exam-specs: (root) — no exam-spec files found');
const levelsSeen: string[] = [];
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
  if (result.success) {
    const { level } = result.data;
    levelsSeen.push(level);
    if (file !== `${level.toLowerCase()}.json`) {
      errors.push(
        `${file}: level — file name must be '${level.toLowerCase()}.json' for level ${level}`,
      );
    }
  } else {
    for (const issue of result.error.issues) {
      errors.push(`${file}: ${issue.path.join('.') || '(root)'} — ${issue.message}`);
    }
  }
}

if (files.length > 0) {
  for (const level of LEVELS) {
    const count = levelsSeen.filter((l) => l === level).length;
    if (count !== 1) {
      errors.push(
        `content/exam-specs: level — expected exactly one file for ${level}, found ${count}`,
      );
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`validate:content OK (${files.length} files)`);
