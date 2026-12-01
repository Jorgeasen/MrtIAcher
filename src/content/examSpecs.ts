import type { Level } from '../domain/types';
import b1 from '../../content/exam-specs/b1.json';
import b2 from '../../content/exam-specs/b2.json';
import { examSpecSchema } from './examSpec';
import type { ExamSpec } from './examSpec';

let cache: Record<Level, ExamSpec> | undefined;

function load(): Record<Level, ExamSpec> {
  if (cache === undefined) {
    cache = { B1: examSpecSchema.parse(b1), B2: examSpecSchema.parse(b2) };
  }
  return cache;
}

export function getExamSpec(level: Level): ExamSpec {
  return load()[level];
}
