import { getExamSpec } from '../../../content/examSpecs';
import { ANCHOR_KEYS } from '../../../content/rubric';
import type { Rubric, RubricCriteria } from '../../../content/rubric';
import type { CriterionId } from '../../../domain/grading';
import type { OralTaskType } from '../../../domain/types';

// A B1 rubric with test descriptors for every oral criterion (the real oral descriptors arrive with
// the content). Written descriptors are left out: speaking screens never read them.

function criteria(type: OralTaskType, ids: readonly CriterionId[]): RubricCriteria {
  return Object.fromEntries(
    ids.map((id) => [
      id,
      {
        anchors: Object.fromEntries(
          ANCHOR_KEYS.map((key) => [key, `${type} ${id} band ${key} descriptor.`]),
        ),
      },
    ]),
  );
}

function slotCriteria(slot: string): CriterionId[] {
  const spec = getExamSpec('B1');
  const task = [...spec.activities.speaking.tasks, ...spec.activities.mediation.tasks].find(
    (t) => t.id === slot,
  );
  return task?.rubric?.criteria ?? [];
}

export const oralRubricFixture: Rubric = {
  level: 'B1',
  written: {},
  oral: {
    'oral-monologue': criteria('oral-monologue', slotCriteria('speaking-1')),
    'oral-dialogue': criteria('oral-dialogue', slotCriteria('speaking-2')),
    'oral-mediation': criteria('oral-mediation', slotCriteria('mediation-oral')),
  },
};
