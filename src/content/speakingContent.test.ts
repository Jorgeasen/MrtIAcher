import { describe, expect, it } from 'vitest';
import { speakingFixture } from '../test/fixtures/speaking';
import type { ExamSpec } from './examSpec';
import { getExamSpec } from './examSpecs';
import { checkSpeakingAgainstExamSpec, speakingTaskSchema } from './speakingContent';

const MONOLOGUE = 'b1-speaking-oral-monologue-0001';
const DIALOGUE = 'b1-speaking-oral-dialogue-0001';
const MEDIATION = 'b1-mediation-oral-mediation-0001';

function messages(input: unknown): string[] {
  const result = speakingTaskSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')} ${i.message}`);
}

describe('speakingTaskSchema', () => {
  it('accepts a valid monologue, dialogue and oral mediation', () => {
    expect(messages(speakingFixture(MONOLOGUE))).toEqual([]);
    expect(messages(speakingFixture(DIALOGUE))).toEqual([]);
    expect(messages(speakingFixture(MEDIATION))).toEqual([]);
  });

  it('needs exactly three monologue questions', () => {
    const task = speakingFixture(MONOLOGUE);
    task.questions = ['One?', 'Two?'];
    expect(messages(task).join('\n')).toContain('questions');
  });

  it('needs between one and three dialogue goals', () => {
    const empty = speakingFixture(DIALOGUE);
    empty.goals = [];
    expect(messages(empty).join('\n')).toContain('goals');
    const four = speakingFixture(DIALOGUE);
    four.goals = ['A.', 'B.', 'C.', 'D.'];
    expect(messages(four).join('\n')).toContain('goals');
  });

  it('needs both roles in a dialogue', () => {
    const task = speakingFixture(DIALOGUE);
    task.roles = { candidateA: 'You want a party.' };
    expect(messages(task).join('\n')).toContain('roles');
  });

  it('rejects an oral mediation without infographic', () => {
    const task = speakingFixture(MEDIATION);
    delete task.infographic;
    expect(messages(task).join('\n')).toContain('infographic');
  });

  it('accepts an oral mediation without the optional mediationKey', () => {
    const task = speakingFixture(MEDIATION);
    delete task.mediationKey;
    expect(messages(task)).toEqual([]);
  });

  it.each([MONOLOGUE, DIALOGUE])('rejects a mediationKey on %s', (id) => {
    expect(messages({ ...speakingFixture(id), mediationKey: 'x' }).length).toBeGreaterThan(0);
  });

  it('rejects a blank instruction', () => {
    expect(messages({ ...speakingFixture(MONOLOGUE), instructions: ' ' }).join('\n')).toContain(
      'instructions',
    );
  });

  it('rejects an activity or slot that does not belong to the type', () => {
    expect(
      messages({ ...speakingFixture(MEDIATION), activity: 'speaking' }).length,
    ).toBeGreaterThan(0);
    expect(messages({ ...speakingFixture(MONOLOGUE), slot: 'speaking-2' }).length).toBeGreaterThan(
      0,
    );
  });

  it('requires the id to follow <level>-<activity>-<type>-NNNN', () => {
    const task = { ...speakingFixture(MONOLOGUE), id: 'b1-speaking-oral-dialogue-0001' };
    expect(messages(task).join('\n')).toContain('id');
  });
});

describe('checkSpeakingAgainstExamSpec', () => {
  const b1 = getExamSpec('B1');
  const parse = (data: unknown) => speakingTaskSchema.parse(data);

  it('accepts tasks that match their slot', () => {
    for (const id of [MONOLOGUE, DIALOGUE, MEDIATION]) {
      expect(checkSpeakingAgainstExamSpec(parse(speakingFixture(id)), b1)).toEqual([]);
    }
  });

  it('fails when the slot does not exist in the exam spec', () => {
    const spec: ExamSpec = structuredClone(b1);
    spec.activities.speaking.tasks = spec.activities.speaking.tasks.filter(
      (t) => t.id !== 'speaking-1',
    );
    const task = parse(speakingFixture(MONOLOGUE));
    expect(checkSpeakingAgainstExamSpec(task, spec).join('\n')).toMatch(/slot — 'speaking-1'/);
  });

  it('fails when the slot has another type', () => {
    const spec: ExamSpec = structuredClone(b1);
    spec.activities.mediation.tasks.find((t) => t.id === 'mediation-oral')!.type = 'oral-dialogue';
    const task = parse(speakingFixture(MEDIATION));
    expect(checkSpeakingAgainstExamSpec(task, spec).join('\n')).toMatch(
      /type — slot 'mediation-oral'/,
    );
  });

  it('fails when the level does not match', () => {
    const task = parse(speakingFixture(DIALOGUE));
    expect(checkSpeakingAgainstExamSpec(task, getExamSpec('B2')).join('\n')).toMatch(/level/);
  });
});
