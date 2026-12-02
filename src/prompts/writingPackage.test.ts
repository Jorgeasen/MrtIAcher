import { describe, expect, it } from 'vitest';
import { ANCHOR_KEYS } from '../content/rubric';
import type { Rubric } from '../content/rubric';
import { getRubric } from '../content/rubrics';
import { getExamSpec } from '../content/examSpecs';
import { gradedCriteria } from '../content/examSpec';
import type { TaskSpec } from '../content/examSpec';
import { writingTaskSchema } from '../content/writingContent';
import type {
  WritingCoproductionContent,
  WritingProductionContent,
  WritingTaskContent,
} from '../content/writingContent';
import { countWords } from '../domain/wordCount';
import { writingFixture } from '../test/fixtures/writing';
import { formatMarksBlock } from './marksBlock';
import { buildWritingPackage, CRITERION_NAMES } from './writingPackage';
import type { PackageTask } from './writingPackage';

const spec = getExamSpec('B1');

function b1Rubric(): Rubric {
  const rubric = getRubric('B1');
  if (!rubric) throw new Error('no B1 rubric');
  return rubric;
}

function content(id: string): WritingTaskContent {
  return writingTaskSchema.parse(writingFixture(id));
}

function slot(task: WritingTaskContent): TaskSpec {
  const found = spec.activities.writing.tasks.find((t) => t.id === task.slot);
  if (!found) throw new Error(`no slot ${task.slot}`);
  return found;
}

const production = content('b1-writing-written-production-0001') as WritingProductionContent;
const coproduction = content(
  'b1-writing-written-coproduction-mediation-0001',
) as WritingCoproductionContent;

const productionText =
  "Last year I started climbing at a small gym near my school. It's hard but fun, and my friends come too.";
const coproductionText = 'Hi Sam! Thanks for your email. Take the bus: a ticket costs 1.50 euros.';

function packageTask(
  task: WritingTaskContent,
  medium: 'typed' | 'paper',
  text?: string,
): PackageTask {
  const taskSpec = slot(task);
  return { content: task, taskSpec, criteria: gradedCriteria(spec, taskSpec), text, medium };
}

function sectionPackage(): string {
  return buildWritingPackage({
    level: 'B1',
    rubric: b1Rubric(),
    tasks: [
      packageTask(production, 'typed', productionText),
      packageTask(coproduction, 'typed', coproductionText),
    ],
  });
}

describe('buildWritingPackage', () => {
  it('sets the examiner role for the level and a single marker', () => {
    const text = sectionPackage();
    for (const fragment of ['examiner', 'EOI', 'Andalucía', 'B1', 'single marker']) {
      expect(text).toContain(fragment);
    }
  });

  it('includes each task with its id, instructions, three points and word range', () => {
    const text = sectionPackage();
    for (const task of [production, coproduction]) {
      expect(text).toContain(task.id);
      expect(text).toContain(task.instructions);
      for (const point of task.points) expect(text).toContain(point);
      const { wordsMin, wordsMax } = slot(task);
      expect(text).toContain(`${wordsMin}-${wordsMax} words`);
    }
  });

  it('includes the typed text between delimiters with its word count', () => {
    const text = sectionPackage();
    for (const typed of [productionText, coproductionText]) {
      expect(text).toContain(
        `Candidate's text (${countWords(typed)} words, counted by the app):\n` +
          `----- BEGIN CANDIDATE TEXT -----\n${typed}\n----- END CANDIDATE TEXT -----`,
      );
    }
  });

  it('includes the input message, the infographic as text and the mediation focus', () => {
    const text = sectionPackage();
    expect(text).toContain(coproduction.input.from);
    expect(text).toContain(coproduction.input.subject ?? 'no subject');
    expect(text).toContain(coproduction.input.body);
    expect(text).toContain(coproduction.infographic.title);
    expect(text).toContain(coproduction.infographic.source);
    for (const section of coproduction.infographic.sections) {
      expect(text).toContain(section.heading);
      for (const fact of section.facts) expect(text).toContain(fact);
    }
    expect(text).toContain(coproduction.mediationFocus);
  });

  it('gives the marker the mediation key, labelled as marker-only', () => {
    expect(coproduction.mediationKey).toBeDefined();
    expect(sectionPackage()).toContain(
      `Mediation key (for the marker only): ${coproduction.mediationKey ?? ''}`,
    );
  });

  it('leaves out the mediation key line when the task has none', () => {
    const withoutKey: WritingCoproductionContent = { ...coproduction };
    delete withoutKey.mediationKey;
    const text = buildWritingPackage({
      level: 'B1',
      rubric: b1Rubric(),
      tasks: [packageTask(withoutKey, 'typed', coproductionText)],
    });
    expect(text).toContain(`Mediation focus: ${coproduction.mediationFocus}`);
    expect(text).not.toContain('Mediation key');
  });

  it('does not add coproduction material to a production-only package', () => {
    const text = buildWritingPackage({
      level: 'B1',
      rubric: b1Rubric(),
      tasks: [packageTask(production, 'typed', productionText)],
    });
    expect(text).not.toContain(coproduction.input.body);
    expect(text).not.toContain('Infographic');
    expect(text).not.toContain(CRITERION_NAMES['mediation-task']);
  });

  it('includes every graded criterion with its six anchors', () => {
    const text = sectionPackage();
    const rubric = b1Rubric();
    const ids = [
      'task-fulfilment',
      'organisation',
      'range',
      'accuracy',
      'mediation-task',
      'mediation-strategies',
    ] as const;
    for (const id of ids) {
      expect(text).toContain(`${CRITERION_NAMES[id]} (${id})`);
      const criterion = rubric.criteria[id];
      if (!criterion) throw new Error(`rubric lacks ${id}`);
      for (const key of ANCHOR_KEYS) expect(text).toContain(`${key}: ${criterion.anchors[key]}`);
    }
  });

  it('gives the full scale and asks for 9, 7, 5 and 2.5 between the official anchors', () => {
    const text = sectionPackage();
    expect(text).toContain('10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0');
    expect(text).toContain('10, 8, 6.5, 4, 1 and 0');
    expect(text).toMatch(/9 \(between 10 and 8\)/);
    expect(text).toMatch(/7 \(between 8 and 6\.5\)/);
    expect(text).toMatch(/5 \(between 6\.5 and 4\)/);
    expect(text).toMatch(/2\.5 \(between 4 and 1\)/);
    expect(text).toContain('A 0 in one of the four writing criteria normally means 0 in all four.');
    expect(text).toContain(
      'a reply that uses nothing from the source can get 0 in mediation and still be marked normally for writing',
    );
    expect(text).not.toContain('0 in all of them');
  });

  it('asks for feedback in English', () => {
    expect(sectionPackage()).toContain('Write your feedback in English');
  });

  it('shows an example marks block per task with its own and mediation criteria', () => {
    const text = sectionPackage();
    expect(text).toContain(
      formatMarksBlock(production.id, {
        'task-fulfilment': '<band>',
        organisation: '<band>',
        range: '<band>',
        accuracy: '<band>',
      }),
    );
    expect(text).toContain(
      formatMarksBlock(coproduction.id, {
        'task-fulfilment': '<band>',
        organisation: '<band>',
        range: '<band>',
        accuracy: '<band>',
        'mediation-task': '<band>',
        'mediation-strategies': '<band>',
      }),
    );
  });

  it('with paper points to the attached photo and has no text or word count', () => {
    const text = buildWritingPackage({
      level: 'B1',
      rubric: b1Rubric(),
      tasks: [packageTask(production, 'paper', productionText)],
    });
    expect(text).toContain('attached photo');
    expect(text).not.toContain(productionText);
    expect(text).not.toContain('BEGIN CANDIDATE TEXT');
    expect(text).not.toContain('counted by the app');
  });

  it('names the photo of each paper task', () => {
    const text = buildWritingPackage({
      level: 'B1',
      rubric: b1Rubric(),
      tasks: [packageTask(production, 'paper'), packageTask(coproduction, 'paper')],
    });
    expect(text).toContain(
      `The candidate's handwritten text for Task 1 (${production.id}) is in the 1st attached photo (Task 1).`,
    );
    expect(text).toContain(
      `The candidate's handwritten text for Task 2 (${coproduction.id}) is in the 2nd attached photo (Task 2).`,
    );
  });

  it('calls the only photo of a single paper task "the attached photo"', () => {
    const text = buildWritingPackage({
      level: 'B1',
      rubric: b1Rubric(),
      tasks: [packageTask(production, 'paper')],
    });
    expect(text).toContain(
      `The candidate's handwritten text for Task 1 (${production.id}) is in the attached photo. Estimate`,
    );
  });

  it('says that a text clearly outside the word range lowers Task fulfilment', () => {
    expect(sectionPackage()).toContain(
      'A text clearly outside the word range must be reflected in Task fulfilment, as its descriptors say; for a handwritten text, estimate the word count from the photo.',
    );
  });

  it('asks for each marks block inside a code block', () => {
    const text = sectionPackage();
    expect(text).toContain('inside its own ``` code block');
    expect(text).toContain('except the closing ```');
    expect(text).toContain(
      '```\n' +
        formatMarksBlock(production.id, {
          'task-fulfilment': '<band>',
          organisation: '<band>',
          range: '<band>',
          accuracy: '<band>',
        }) +
        '\n```',
    );
  });

  it('treats a missing typed text as an empty text of 0 words', () => {
    const text = buildWritingPackage({
      level: 'B1',
      rubric: b1Rubric(),
      tasks: [packageTask(production, 'typed')],
    });
    expect(text).toContain("Candidate's text (0 words, counted by the app)");
  });

  it('throws when the rubric lacks a graded criterion', () => {
    const rubric: Rubric = { level: 'B1', criteria: { ...b1Rubric().criteria } };
    delete rubric.criteria.range;
    expect(() =>
      buildWritingPackage({
        level: 'B1',
        rubric,
        tasks: [packageTask(production, 'typed', productionText)],
      }),
    ).toThrow(/range/);
  });
});
