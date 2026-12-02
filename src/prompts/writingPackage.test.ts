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
import { writingFixture, writingFixtureFiles } from '../test/fixtures/writing';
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

describe('buildWritingPackage (pinned output)', () => {
  it('produces the same package for all writing fixtures and the real B1 rubric', () => {
    const tasks = Object.values(writingFixtureFiles)
      .map((file) => writingTaskSchema.parse(file))
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((task, i) => ({ ...packageTask(task, 'typed', `Sample text number ${i}.`) }));
    expect(buildWritingPackage({ level: 'B1', rubric: b1Rubric(), tasks })).toMatchInlineSnapshot(`
      "You are an examiner of the certification exams (PEC) of the Escuelas Oficiales de Idiomas (EOI) of Andalucía, English, level B1.
      You are the single marker of this candidate's writing: give one band per criterion, using the rubric below as an official examiner would, and judge the text against what is expected at B1.
      This package contains 2 writing tasks from one exam section. Mark each task on its own.

      === TASK 1 of 2: b1-writing-written-coproduction-mediation-0001 ===
      Type: Written coproduction with mediation
      Title: Getting to the city centre
      Instructions: Your friend Sam is visiting your town next month. Read the email and the information about local buses. Write a reply to Sam.
      The text must cover these three points:
      1. Thank Sam for the email.
      2. Tell Sam the best way to get to the city centre.
      3. Suggest a plan for the first evening.
      Word range: 100-125 words.

      Input message (email from Sam):
      Subject: My visit
      Hi! I arrive at the train station at six in the evening. How can I get to your flat? Is the bus cheap? See you soon, Sam

      Infographic (text version): "City buses" (source: Town Transport Office)
      - Prices
        - One ticket costs 1.50 euros.
        - A day ticket costs 4 euros.
      - Times
        - Buses leave every 15 minutes.
        - The last bus leaves at midnight.

      Mediation focus: Tell Sam the price and times of the buses in simple words, choosing only what Sam needs for the trip.
      Mediation key (for the marker only): Expected: a single ticket costs 1.50 euros and buses leave every 15 minutes. Not needed: the day ticket.

      Candidate's text (4 words, counted by the app):
      ----- BEGIN CANDIDATE TEXT -----
      Sample text number 0.
      ----- END CANDIDATE TEXT -----

      Criteria for this task: Task fulfilment (task-fulfilment), Organisation (organisation), Range and variety (range), Accuracy (accuracy), Mediation: task fulfilment (mediation-task), Mediation strategies (mediation-strategies).
      The same text is also marked for written mediation: how well the candidate relays the information from the input and the infographic to the reader, following the mediation focus (and the mediation key, when one is given).

      === TASK 2 of 2: b1-writing-written-production-0001 ===
      Type: Written production
      Title: A new hobby
      Instructions: You have started a new hobby. Write a post for your school blog about it.
      The text must cover these three points:
      1. Say what the hobby is and how you started it.
      2. Explain what you like about it.
      3. Give some advice to people who want to try it.
      Word range: 125-150 words.

      Candidate's text (4 words, counted by the app):
      ----- BEGIN CANDIDATE TEXT -----
      Sample text number 1.
      ----- END CANDIDATE TEXT -----

      Criteria for this task: Task fulfilment (task-fulfilment), Organisation (organisation), Range and variety (range), Accuracy (accuracy).

      RUBRIC
      Band scale for every criterion: 10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0. Use only these ten values.
      Descriptors are given for the anchor bands 10, 8, 6.5, 4, 1 and 0. When a text falls between two anchors, use the band between them: 9 (between 10 and 8), 7 (between 8 and 6.5), 5 (between 6.5 and 4) and 2.5 (between 4 and 1).
      Band 0 is one verdict on the whole text: it is not good enough even for band 1, or it ignores the task. A 0 in one of the four writing criteria normally means 0 in all four. The two mediation criteria are judged separately: a reply that uses nothing from the source can get 0 in mediation and still be marked normally for writing.
      A text clearly outside the word range must be reflected in Task fulfilment, as its descriptors say; for a handwritten text, estimate the word count from the photo.

      Task fulfilment (task-fulfilment)
        10: The text does everything the task asks. Each point is carried out with the function it calls for (for example describing, telling a story, recommending, inviting, giving advice) and is supported by relevant ideas and examples. Nothing important is missing or off the point. The length is within the word range. Whether information from the source is relayed correctly is judged under the mediation criteria, not here.
        8: The text does most of what the task asks. All points are dealt with and most are supported by relevant ideas or examples, although one may be thinner than the others. The length is within the word range.
        6.5: The text does a large part of what the task asks. Every point is at least addressed, but one or two are brief, general or only partly relevant. The length is roughly right, perhaps a little outside the range.
        4: The text only partly does what the task asks. A point is missing or barely touched, the function a point asks for is not really carried out (for example a recommendation with no reason, or a story with no events), or some content is off the point or copied from the instructions. The length is clearly too short or too long.
        1: The text is far from doing what the task asks. Most points are missing or irrelevant, and few ideas fit the task. The length is very far from the word range.
        0: The text cannot be given even the lowest band: it is blank, unreadable, unrelated to the task (for example learnt by heart), or too short to judge.

      Organisation (organisation)
        10: Very easy to follow. Ideas come in a clear, logical order and are grouped into sensible paragraphs. The conventions of the text type (greeting and closing, title, paragraphs) are used almost without fault. Simple linking and reference words (and, but, because, so, then, also, however, this, it, they) do their job very well. Punctuation is almost always correct.
        8: Easy to follow. The order of ideas works in most of the text and the layout is mostly right. Simple linking and reference words work well in most places, perhaps with some repetition. Punctuation is correct in most of the text.
        6.5: Easy to follow most of the time, although the order of ideas or the paragraphs slip in places. The layout of the text type is broadly right. Simple linkers connect ideas reasonably well, even if they are repetitive or sometimes misused. Punctuation is largely correct.
        4: Only partly well organised. Large parts are hard to follow because ideas are listed, jump about or are not grouped. The layout of the text type is only partly respected. Linking is often missing, wrong or not enough. Punctuation is often wrong.
        1: Very hard to follow. Ideas have almost no order or grouping, the conventions of the text type are hardly present, linking is wrong or absent, and punctuation is very often wrong.
        0: The organisation cannot be assessed: the text is blank, too short, unreadable or unrelated to the task.

      Range and variety (range)
        10: A wide variety of simple structures covers everything the task needs, and more complex ones (for example relative clauses, conditionals, the present perfect, comparisons, sentences joined with because, when or although) are used often. Vocabulary is varied and precise enough for every point, with some fixed expressions. The register suits the reader and the text type almost throughout.
        8: A fairly wide variety of simple structures covers the task in general, and some more complex ones are used. Vocabulary is fairly varied and generally fits the task. The register suits the reader in most of the text.
        6.5: Enough simple structures to meet the basic needs of the task, with more complex ones only now and then. Vocabulary is sufficient for the basic needs, even if it is repetitive or general. The register is largely right, with a few slips (for example a very formal phrase in a message to a friend).
        4: A limited variety of simple structures, just enough for the basic needs of the task, and very few attempts at complex ones. Limited vocabulary leaves gaps or vague expressions. The register is partly wrong for the reader.
        1: A very limited set of simple structures and words, not enough for the basic needs of the task, and no attempt at complex structures. The register is often wrong for the reader.
        0: There is not enough language to assess range: the text is blank, too short, unreadable or unrelated to the task.

      Accuracy (accuracy)
        10: Simple structures are almost always correct and more complex ones are mostly correct. Vocabulary is used correctly almost throughout. Errors, including spelling, seldom get in the way of understanding.
        8: Simple structures are correct in most of the text and some complex ones are correct. Vocabulary is mostly used correctly. Errors, including spelling, do not often get in the way of understanding.
        6.5: Most simple structures are largely correct and some complex ones are used with partial success. Vocabulary is largely correct. Errors, including spelling, sometimes make the reader stop or reread, but the message gets through.
        4: Errors are frequent in most structures and in vocabulary, and they (spelling included) often make parts of the text hard to understand.
        1: Errors are very frequent in most structures and in vocabulary, and they (spelling included) make much of the text very hard to understand.
        0: Accuracy cannot be assessed: the text is blank, too short, unreadable or unrelated to the task.

      Mediation: task fulfilment (mediation-task)
        10: The reply fits the mediation task almost completely. Almost all the information this reader needs is picked out of the source and passed on correctly, and it is presented in a coherent order that is very easy to follow.
        8: The reply fits the task in most respects. Most of the information the reader needs is picked out and passed on correctly, and the relayed information is coherent and easy to follow.
        6.5: The reply fits the task to a large extent. A large part of the relevant information is picked out and passed on, although a point may be missing or imprecise, or mixed with details the reader does not need. The relayed information is easy to follow most of the time.
        4: The reply fits the task only partly. Little of the relevant information reaches the reader, or it is wrong or not chosen with this reader's needs in mind. Quite a few parts of the relayed information are hard to follow.
        1: The reply is far from the task. Hardly any relevant information is picked out or passed on, and what there is is very hard to follow.
        0: Nothing from the source is passed on, or the text is blank or does not relate to the source or the task.

      Mediation strategies (mediation-strategies)
        10: Uses a very wide range of strategies to select and expand the source information for this reader, and uses them very effectively: keeping only what matters to them, grouping or combining facts, simplifying, and adding a short explanation, comparison or example where it helps (for example working out which option is cheaper for them). The information is almost always given in the candidate's own words and structures, at a level the reader understands easily.
        8: Uses a wide range of these strategies, effectively in most places. The information is mostly given in the candidate's own words and structures, and the reader understands it without effort in most of the text.
        6.5: Uses a generally wide range of these strategies, effective to a large extent. Some phrases are taken straight from the source, but the candidate's own language is largely suitable for the reader to understand.
        4: Uses too few of these strategies, with little effect. Information is mostly copied or listed as it appears in the source, with little selection, explanation or adaptation, and the candidate's own language is often not suitable for the reader.
        1: Uses far too few of these strategies, with very little effect. Whole chunks are copied, or the information comes in a form the reader cannot use, and the candidate's own language is rarely suitable for the reader.
        0: No mediation strategies can be observed: nothing from the source is used, or the text is blank or unrelated to the task.

      WHAT TO RETURN
      Write your feedback in English. For each task: the strengths of the text, the main errors each with its correction, and what the candidate should do to reach a higher band in each criterion.
      Then, at the very end of your answer, write one marks block for each task, exactly in this format, each block inside its own \`\`\` code block so that its line breaks survive copying: one key per line, the task id as given, each criterion id followed by one band from the scale (replace <band>), and nothing after the last END-MARKS except the closing \`\`\`.

      \`\`\`
      MRTIACHER-MARKS
      task: b1-writing-written-coproduction-mediation-0001
      task-fulfilment: <band>
      organisation: <band>
      range: <band>
      accuracy: <band>
      mediation-task: <band>
      mediation-strategies: <band>
      END-MARKS
      \`\`\`

      \`\`\`
      MRTIACHER-MARKS
      task: b1-writing-written-production-0001
      task-fulfilment: <band>
      organisation: <band>
      range: <band>
      accuracy: <band>
      END-MARKS
      \`\`\`
      "
    `);
  });
});
