import type { TFunction } from 'i18next';
import { getExamSpec } from '../../content/examSpecs';
import type { TaskContent } from '../../content/taskContent';
import type { Activity, Level } from '../../domain/types';

/** The labels under a task's title: task type, number of questions and level. */
export function taskChips(task: TaskContent, t: TFunction): string[] {
  return [
    t(`taskType.${task.type}`),
    t('task.questions', { count: task.items.length }),
    task.level,
  ];
}

/** Where a practice task of any activity sits in the exam, e.g. «Reading · Part 2». */
export function taskCrumb(
  task: { level: Level; activity: Activity; slot: string },
  t: TFunction,
): string {
  const slots = getExamSpec(task.level).activities[task.activity].tasks;
  const part = slots.findIndex((s) => s.id === task.slot) + 1;
  const activity = t(`nav.${task.activity}`);
  return part > 0 ? t('task.crumb', { activity, n: part }) : activity;
}

/** The labels under a writing task's title: task type, word range and level. */
export function writingChips(
  task: { type: string; level: Level },
  spec: { wordsMin?: number | undefined; wordsMax?: number | undefined },
  t: TFunction,
): string[] {
  return [
    t(`taskType.${task.type}`),
    t('writing.wordsChip', { min: spec.wordsMin ?? 0, max: spec.wordsMax ?? 0 }),
    task.level,
  ];
}
