import { describe, expect, it } from 'vitest';
import { gradedCriteria } from '../content/examSpec';
import type { TaskSpec } from '../content/examSpec';
import { getExamSpec } from '../content/examSpecs';
import { ANCHOR_KEYS } from '../content/rubric';
import type { Rubric, RubricCriteria } from '../content/rubric';
import { speakingTaskSchema } from '../content/speakingContent';
import type {
  OralDialogueContent,
  OralMediationContent,
  OralMonologueContent,
  SpeakingTaskContent,
} from '../content/speakingContent';
import type { CriterionId } from '../domain/grading';
import type { OralTaskType } from '../domain/types';
import { speakingFixture } from '../test/fixtures/speaking';
import { formatMarksBlock, parseMarksBlocks } from './marksBlock';
import { buildSpeakingPass } from './speakingPass';
import type { SpeakingPassTask } from './speakingPass';
import { CRITERION_NAMES } from './writingPackage';

const spec = getExamSpec('B1');

function content(id: string): SpeakingTaskContent {
  return speakingTaskSchema.parse(speakingFixture(id));
}

const monologue = content('b1-speaking-oral-monologue-0001') as OralMonologueContent;
const dialogue = content('b1-speaking-oral-dialogue-0001') as OralDialogueContent;
const mediation = content('b1-mediation-oral-mediation-0001') as OralMediationContent;

function slot(task: SpeakingTaskContent): TaskSpec {
  const found = spec.activities[task.activity].tasks.find((t) => t.id === task.slot);
  if (!found) throw new Error(`no slot ${task.slot}`);
  return found;
}

function passTask(task: SpeakingTaskContent, transcript?: string): SpeakingPassTask {
  const taskSpec = slot(task);
  return { content: task, taskSpec, criteria: gradedCriteria(spec, taskSpec).own, transcript };
}

/** Descriptor de prueba reconocible: `<tipo> <criterio> <ancla>`. */
function descriptor(type: OralTaskType, id: CriterionId, key: string): string {
  return `${type} ${id} band ${key} descriptor.`;
}

function oralCriteria(type: OralTaskType, ids: readonly CriterionId[]): RubricCriteria {
  return Object.fromEntries(
    ids.map((id) => [
      id,
      { anchors: Object.fromEntries(ANCHOR_KEYS.map((k) => [k, descriptor(type, id, k)])) },
    ]),
  );
}

const rubric: Rubric = {
  level: 'B1',
  written: {},
  oral: {
    'oral-monologue': oralCriteria('oral-monologue', slot(monologue).rubric?.criteria ?? []),
    'oral-dialogue': oralCriteria('oral-dialogue', slot(dialogue).rubric?.criteria ?? []),
    'oral-mediation': oralCriteria('oral-mediation', slot(mediation).rubric?.criteria ?? []),
  },
};

function voicePass(tasks: SpeakingPassTask[]): string {
  return buildSpeakingPass({ level: 'B1', tasks, rubric, mode: 'voice' });
}

function transcriptPass(tasks: SpeakingPassTask[]): string {
  return buildSpeakingPass({ level: 'B1', tasks, rubric, mode: 'transcript' });
}

const monologueTranscript = 'At the weekend I usually go to the beach with my family.';
const mediationTranscript = 'Hi Alex, the pool has adult classes on Tuesday and Thursday.';

describe('buildSpeakingPass (voice)', () => {
  it('makes Claude the examiner of the monologue with the three questions and the timing', () => {
    const text = voicePass([passTask(monologue)]);
    for (const fragment of ['examiner', 'EOI', 'Andalucía', 'B1', monologue.id]) {
      expect(text).toContain(fragment);
    }
    expect(text).toContain(monologue.instructions);
    for (const question of monologue.questions) expect(text).toContain(question);
    expect(text).toContain('Preparation: 8 minutes');
    expect(text).toContain('Speaking time: 5-5.5 minutes');
    expect(text).toMatch(/do not help/i);
  });

  it('makes Claude candidate B of the dialogue, opened and closed by the examiner', () => {
    const text = voicePass([passTask(dialogue)]);
    expect(text).toContain(dialogue.situation);
    expect(text).toContain(dialogue.roles.candidateA);
    expect(text).toContain(dialogue.roles.candidateB);
    for (const goal of dialogue.goals) expect(text).toContain(goal);
    expect(text).toContain('candidate B');
    expect(text).toMatch(/short turns/i);
    expect(text).toContain('at B1 level');
    expect(text).toMatch(/as the examiner, open the task/i);
    expect(text).toMatch(/as the examiner again, close the task/i);
    expect(text).toContain('Speaking time: about 5 minutes');
  });

  it('does not ask Claude to keep time: the candidate follows the app timer', () => {
    const text = voicePass([passTask(monologue), passTask(dialogue), passTask(mediation)]);
    expect(text).not.toMatch(/keep the time/i);
    expect(text).not.toMatch(/stop them politely/i);
    expect(text).toMatch(/you cannot see a clock/i);
    expect(text).toMatch(/the candidate follows the app's timer/i);
    expect(text).toMatch(/do not stop the candidate on your own/i);
    expect(text).toMatch(/only if the candidate says they have finished very early/i);
  });

  it('tells Claude how to open the conversation without reading the pass aloud', () => {
    expect(voicePass([passTask(monologue)])).toContain(
      'Your first reply: one short sentence saying you are ready to start; do not read this text aloud.',
    );
  });

  it('gives the mediation examiner the infographic, the recipient and a marker-only key', () => {
    const text = voicePass([passTask(mediation)]);
    expect(text).toContain(mediation.recipient);
    expect(text).toContain(mediation.situation);
    expect(text).toContain(mediation.infographic.title);
    for (const section of mediation.infographic.sections) {
      expect(text).toContain(section.heading);
      for (const fact of section.facts) expect(text).toContain(fact);
    }
    expect(text).toContain(mediation.mediationFocus);
    expect(text).toContain(`Mediation key (for the marker only): ${mediation.mediationKey ?? ''}`);
    expect(text).toContain('Speaking time: 2-2.5 minutes');
    expect(text).toMatch(/read the mediation focus to the candidate as part of the instructions/i);
    expect(text).toMatch(/the mediation key is for you only/i);
  });

  it('asks for a written evaluation in English with one fenced block per task', () => {
    const text = voicePass([passTask(monologue), passTask(mediation)]);
    expect(text).toMatch(/write your evaluation in text/i);
    expect(text).toContain('Write your feedback in English');
    expect(text).toContain(
      '```\n' +
        formatMarksBlock(monologue.id, {
          'task-fulfilment': '<band>',
          organisation: '<band>',
          range: '<band>',
          accuracy: '<band>',
          'phonological-control': '<band>',
        }) +
        '\n```',
    );
    expect(text).toContain(
      '```\n' +
        formatMarksBlock(mediation.id, {
          'mediation-task': '<band>',
          'mediation-strategies': '<band>',
        }) +
        '\n```',
    );
  });

  it('asks for phonological control only as an estimate the candidate will confirm', () => {
    const text = voicePass([passTask(monologue)]);
    expect(text).toMatch(/phonological-control\b[^\n]*\bestimate/i);
    expect(text).toMatch(/confirm[^\n]*listening to (their|the) recording/i);
  });

  it('includes the oral rubric of each task type with its anchors and the in-between bands', () => {
    const text = voicePass([passTask(monologue), passTask(dialogue), passTask(mediation)]);
    for (const task of [monologue, dialogue, mediation]) {
      for (const id of slot(task).rubric?.criteria ?? []) {
        expect(text).toContain(`${CRITERION_NAMES[id]} (${id})`);
        for (const key of ANCHOR_KEYS) {
          expect(text).toContain(`  ${key}: ${descriptor(task.type, id, key)}`);
        }
      }
    }
    expect(text).toContain('Band scale for every criterion: 10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0.');
    expect(text).toContain('anchor bands 10, 8, 6.5, 4, 1 and 0');
    expect(text).toContain(
      '9 (between 10 and 8), 7 (between 8 and 6.5), 5 (between 6.5 and 4) and 2.5 (between 4 and 1)',
    );
    expect(text).toMatch(/A 0 in one of the monologue or dialogue criteria normally means 0/);
  });

  it('puts a section in one text, in the order monologue, dialogue, mediation', () => {
    const text = voicePass([passTask(mediation), passTask(dialogue), passTask(monologue)]);
    const headers = [
      `=== TASK 1 of 3: ${monologue.id} ===`,
      `=== TASK 2 of 3: ${dialogue.id} ===`,
      `=== TASK 3 of 3: ${mediation.id} ===`,
    ];
    const positions = headers.map((header) => text.indexOf(header));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(text).toContain('Preparation: 20 minutes for the three tasks together');
  });

  it('produces marks blocks that parseMarksBlocks reads back', () => {
    const text = voicePass([passTask(monologue), passTask(dialogue)]).replaceAll('<band>', '6.5');
    const parsed = parseMarksBlocks(text, [
      { taskId: monologue.id, criteria: slot(monologue).rubric?.criteria ?? [] },
      { taskId: dialogue.id, criteria: slot(dialogue).rubric?.criteria ?? [] },
    ]);
    expect(parsed.tasks.every((t) => t.ok)).toBe(true);
  });

  it('throws when the rubric has no oral descriptors for a graded criterion', () => {
    const noOral: Rubric = { level: 'B1', written: {} };
    expect(() =>
      buildSpeakingPass({
        level: 'B1',
        tasks: [passTask(monologue)],
        rubric: noOral,
        mode: 'voice',
      }),
    ).toThrow(/oral-monologue.*task-fulfilment/);
  });
});

describe('buildSpeakingPass (transcript)', () => {
  it('includes the transcript between delimiters and warns about recognition errors', () => {
    const text = transcriptPass([passTask(monologue, monologueTranscript)]);
    expect(text).toContain(
      `----- BEGIN TRANSCRIPT -----\n${monologueTranscript}\n----- END TRANSCRIPT -----`,
    );
    expect(text).toMatch(/speech recognition/i);
    expect(text).toMatch(/recognition errors[^\n]*not[^\n]*candidate's errors/i);
    expect(text).toContain(monologue.instructions);
    for (const question of monologue.questions) expect(text).toContain(question);
  });

  it('says fluency is only an estimate from a transcript', () => {
    const text = transcriptPass([passTask(monologue, monologueTranscript)]);
    expect(text).toMatch(/Fluency[^\n]*can only be estimated from a transcript/);
    expect(text).toMatch(/hesitation fillers and restarts[^\n]*do not assume[^\n]*smooth/);
    expect(voicePass([passTask(monologue)])).not.toMatch(/can only be estimated/);
  });

  it('does not ask for phonological control', () => {
    const text = transcriptPass([
      passTask(monologue, monologueTranscript),
      passTask(mediation, mediationTranscript),
    ]);
    expect(text).not.toContain('phonological-control:');
    expect(text).not.toContain('Phonological control (phonological-control)');
    expect(text).toContain(
      formatMarksBlock(monologue.id, {
        'task-fulfilment': '<band>',
        organisation: '<band>',
        range: '<band>',
        accuracy: '<band>',
      }),
    );
    expect(text).toContain(`${mediationTranscript}\n----- END TRANSCRIPT -----`);
  });

  it('is not a voice conversation: no examiner behaviour, written feedback in English', () => {
    const text = transcriptPass([passTask(monologue, monologueTranscript)]);
    expect(text).not.toMatch(/do not help/i);
    expect(text).not.toContain('Preparation:');
    expect(text).not.toContain('Your first reply');
    expect(text).toContain('Write your feedback in English');
    expect(text).toContain('```\nMRTIACHER-MARKS');
  });
});
