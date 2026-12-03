import type { TFunction } from 'i18next';
import { getExamSpec } from '../../content/examSpecs';
import type { TaskContent } from '../../content/taskContent';

/** The labels under a task's title: task type, number of questions and level. */
export function taskChips(task: TaskContent, t: TFunction): string[] {
  return [
    t(`taskType.${task.type}`),
    t('task.questions', { count: task.items.length }),
    task.level,
  ];
}

/** Where a practice task sits in the exam, e.g. «Reading · Part 2». */
export function taskCrumb(task: TaskContent, t: TFunction): string {
  const slots = getExamSpec(task.level).activities[task.activity].tasks;
  const part = slots.findIndex((s) => s.id === task.slot) + 1;
  const activity = t(`nav.${task.activity}`);
  return part > 0 ? t('task.crumb', { activity, n: part }) : activity;
}
