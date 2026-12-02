import { describe, expect, it } from 'vitest';
import type { CriterionId } from '../domain/grading';
import { formatMarksBlock, parseMarksBlocks } from './marksBlock';
import type { ExpectedTask } from './marksBlock';

const WRITING: readonly CriterionId[] = ['task-fulfilment', 'organisation', 'range', 'accuracy'];
const COPRODUCTION: readonly CriterionId[] = [...WRITING, 'mediation-task', 'mediation-strategies'];

const PROD_ID = 'b1-writing-written-production-0001';
const COPROD_ID = 'b1-writing-written-coproduction-mediation-0001';

const practice: readonly ExpectedTask[] = [{ taskId: PROD_ID, criteria: WRITING }];
const section: readonly ExpectedTask[] = [
  { taskId: PROD_ID, criteria: WRITING },
  { taskId: COPROD_ID, criteria: COPRODUCTION },
];

const cleanBlock = [
  'MRTIACHER-MARKS',
  `task: ${PROD_ID}`,
  'task-fulfilment: 7',
  'organisation: 6.5',
  'range: 5',
  'accuracy: 8',
  'END-MARKS',
].join('\n');

const prodMarks = { 'task-fulfilment': 7, organisation: 6.5, range: 5, accuracy: 8 };

describe('formatMarksBlock', () => {
  it('writes one key per line between the markers, in criterion order', () => {
    expect(
      formatMarksBlock(PROD_ID, { accuracy: 8, 'task-fulfilment': 7, organisation: 6.5, range: 5 }),
    ).toBe(cleanBlock);
  });

  it('accepts placeholders', () => {
    expect(formatMarksBlock(PROD_ID, { range: '<band>' })).toBe(
      ['MRTIACHER-MARKS', `task: ${PROD_ID}`, 'range: <band>', 'END-MARKS'].join('\n'),
    );
  });
});

describe('parseMarksBlocks', () => {
  it('reads a clean block', () => {
    expect(parseMarksBlocks(cleanBlock, practice)).toEqual({
      tasks: [{ taskId: PROD_ID, ok: true, marks: prodMarks }],
      foreignTaskIds: [],
    });
  });

  it('reads a block inside a code fence', () => {
    const text = `Here are the marks:\n\n\`\`\`\n${cleanBlock}\n\`\`\`\n`;
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
    ]);
  });

  it('reads a block with text before and after, CRLF and markdown emphasis', () => {
    const block = cleanBlock
      .replace('MRTIACHER-MARKS', '**MRTIACHER-MARKS**')
      .replace('END-MARKS', '*END-MARKS*');
    const text = `## Feedback\r\nGood work overall.\r\n\r\n${block.replace(/\n/g, '\r\n')}\r\n\r\nGood luck!`;
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
    ]);
  });

  it('keeps the last block when a task appears twice', () => {
    const second = cleanBlock.replace('accuracy: 8', 'accuracy: 9');
    expect(parseMarksBlocks(`${cleanBlock}\n\nCorrection:\n${second}`, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: { ...prodMarks, accuracy: 9 } },
    ]);
  });

  it('accepts a decimal comma', () => {
    const text = cleanBlock.replace('organisation: 6.5', 'organisation: 6,5');
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
    ]);
  });

  it.each(['6', '7.5', 'seven', '11'])('rejects %s as an invalid band', (value) => {
    const text = cleanBlock.replace('range: 5', `range: ${value}`);
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      {
        taskId: PROD_ID,
        ok: false,
        partial: { 'task-fulfilment': 7, organisation: 6.5, accuracy: 8 },
        errors: [{ code: 'invalid-band', criterion: 'range', value }],
      },
    ]);
  });

  it('reports a missing criterion and keeps the rest in partial', () => {
    const text = cleanBlock.replace('organisation: 6.5\n', '');
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      {
        taskId: PROD_ID,
        ok: false,
        partial: { 'task-fulfilment': 7, range: 5, accuracy: 8 },
        errors: [{ code: 'missing-criterion', criterion: 'organisation' }],
      },
    ]);
  });

  it('treats an empty value as a missing criterion', () => {
    const text = cleanBlock.replace('organisation: 6.5', 'organisation:');
    expect(parseMarksBlocks(text, practice).tasks[0]).toMatchObject({
      ok: false,
      errors: [{ code: 'missing-criterion', criterion: 'organisation' }],
    });
  });

  it('reports a missing block for the other task of a section', () => {
    expect(parseMarksBlocks(cleanBlock, section).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
      { taskId: COPROD_ID, ok: false, partial: {}, errors: [{ code: 'missing-block' }] },
    ]);
  });

  it('reads both blocks of a section', () => {
    const coprod = formatMarksBlock(COPROD_ID, {
      'task-fulfilment': 8,
      organisation: 7,
      range: 6.5,
      accuracy: 5,
      'mediation-task': 10,
      'mediation-strategies': 4,
    });
    const result = parseMarksBlocks(`Feedback...\n${coprod}\n\n${cleanBlock}`, section);
    expect(result.tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
      {
        taskId: COPROD_ID,
        ok: true,
        marks: {
          'task-fulfilment': 8,
          organisation: 7,
          range: 6.5,
          accuracy: 5,
          'mediation-task': 10,
          'mediation-strategies': 4,
        },
      },
    ]);
  });

  it('lists foreign task ids once, in order of appearance', () => {
    const other = (id: string) => cleanBlock.replace(PROD_ID, id);
    const text = [
      other('b1-writing-written-production-0009'),
      cleanBlock,
      other('other-id'),
      other('b1-writing-written-production-0009'),
    ].join('\n');
    expect(parseMarksBlocks(text, practice)).toEqual({
      tasks: [{ taskId: PROD_ID, ok: true, marks: prodMarks }],
      foreignTaskIds: ['b1-writing-written-production-0009', 'other-id'],
    });
  });

  it('tolerates mixed case and extra spaces in markers and keys', () => {
    const text = [
      '   mrtiacher-Marks   ',
      `  TASK :   ${PROD_ID.toUpperCase()}  `,
      'Task-Fulfilment :  7',
      '  ORGANISATION:6.5',
      '- range: 5',
      '**Accuracy**: 8   ',
      '  End-Marks ',
    ].join('\n');
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
    ]);
  });

  it('ignores unexpected criteria', () => {
    const text = cleanBlock.replace('END-MARKS', 'mediation-task: 7\ninteraction: 99\nEND-MARKS');
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
    ]);
  });

  it('ends a block without END-MARKS at the next marker or the end of the text', () => {
    const coprod = formatMarksBlock(COPROD_ID, {
      'task-fulfilment': 8,
      organisation: 7,
      range: 6.5,
      accuracy: 5,
      'mediation-task': 10,
      'mediation-strategies': 4,
    }).replace('\nEND-MARKS', '');
    const prod = cleanBlock.replace('\nEND-MARKS', '');
    const result = parseMarksBlocks(`${prod}\n${coprod}`, section);
    expect(result.tasks.map((t) => t.ok)).toEqual([true, true]);
  });

  it('never mixes marks from a different task line inside an open block', () => {
    const coprod = formatMarksBlock(COPROD_ID, {
      'task-fulfilment': 8,
      organisation: 7,
      range: 6.5,
      accuracy: 5,
      'mediation-task': 10,
      'mediation-strategies': 4,
    }).replace('\nEND-MARKS', '');
    // Production lines without their MRTIACHER-MARKS line: range is missing.
    const prodLines = [
      `task: ${PROD_ID}`,
      'task-fulfilment: 2.5',
      'organisation: 1',
      'accuracy: 0',
    ];
    const result = parseMarksBlocks([coprod, ...prodLines, 'END-MARKS'].join('\n'), section);
    expect(result.tasks).toEqual([
      {
        taskId: PROD_ID,
        ok: false,
        partial: { 'task-fulfilment': 2.5, organisation: 1, accuracy: 0 },
        errors: [{ code: 'missing-criterion', criterion: 'range' }],
      },
      {
        taskId: COPROD_ID,
        ok: true,
        marks: {
          'task-fulfilment': 8,
          organisation: 7,
          range: 6.5,
          accuracy: 5,
          'mediation-task': 10,
          'mediation-strategies': 4,
        },
      },
    ]);
  });

  it('keeps the block when the same task line is repeated', () => {
    const text = cleanBlock.replace('range: 5', `range: 5\nTask: ${PROD_ID}`);
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
    ]);
  });

  it('reads the fenced format the package asks for', () => {
    const coprod = formatMarksBlock(COPROD_ID, {
      'task-fulfilment': 8,
      organisation: 7,
      range: 6.5,
      accuracy: 5,
      'mediation-task': 10,
      'mediation-strategies': 4,
    });
    const answer = [
      '## Task 1',
      'Strengths: clear paragraphs.',
      '',
      '## Task 2',
      'Errors: "costs" not "cost".',
      '',
      '```',
      cleanBlock,
      '```',
      '',
      '```',
      coprod,
      '```',
    ].join('\n');
    expect(parseMarksBlocks(answer, section).tasks.map((t) => t.ok)).toEqual([true, true]);
  });

  it('accepts numbered list items and table pipes at the line edges', () => {
    const text = [
      'MRTIACHER-MARKS',
      `| task: ${PROD_ID} |`,
      '1. task-fulfilment: 7',
      '2) organisation: 6.5',
      '| range: 5 |',
      '4. accuracy: 8',
      'END-MARKS',
    ].join('\n');
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
    ]);
  });

  it('closes an open block at a code fence so later prose cannot override marks', () => {
    const fenced = cleanBlock.replace('\nEND-MARKS', '');
    const text = `\`\`\`text\n${fenced}\n\`\`\`\n\nTips:\n2) Range: 9`;
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
    ]);
  });

  it('starts a block at a line with the fence and the start marker together', () => {
    const body = cleanBlock.replace('MRTIACHER-MARKS\n', '');
    const text = `\`\`\`MRTIACHER-MARKS\n${body}\n\`\`\``;
    expect(parseMarksBlocks(text, practice).tasks).toEqual([
      { taskId: PROD_ID, ok: true, marks: prodMarks },
    ]);
  });

  it('ignores keys outside any block and blocks without a task line', () => {
    const text = `task: ${PROD_ID}\naccuracy: 2.5\n\nMRTIACHER-MARKS\naccuracy: 1\nEND-MARKS`;
    expect(parseMarksBlocks(text, practice)).toEqual({
      tasks: [{ taskId: PROD_ID, ok: false, partial: {}, errors: [{ code: 'missing-block' }] }],
      foreignTaskIds: [],
    });
  });

  it('reports missing blocks for text with no block at all', () => {
    expect(parseMarksBlocks('Nice essay!', section).tasks).toEqual([
      { taskId: PROD_ID, ok: false, partial: {}, errors: [{ code: 'missing-block' }] },
      { taskId: COPROD_ID, ok: false, partial: {}, errors: [{ code: 'missing-block' }] },
    ]);
  });
});

describe('parseMarksBlocks with optional criteria', () => {
  const MONO_ID = 'b1-speaking-oral-monologue-0001';
  const MONOLOGUE: readonly CriterionId[] = [
    'task-fulfilment',
    'organisation',
    'range',
    'accuracy',
  ];
  const expected: readonly ExpectedTask[] = [
    { taskId: MONO_ID, criteria: MONOLOGUE, optionalCriteria: ['phonological-control'] },
  ];
  const marks = { 'task-fulfilment': 7, organisation: 6.5, range: 5, accuracy: 8 };
  const block = (extra: string) =>
    [
      'MRTIACHER-MARKS',
      `task: ${MONO_ID}`,
      'task-fulfilment: 7',
      'organisation: 6.5',
      'range: 5',
      'accuracy: 8',
      ...(extra ? [extra] : []),
      'END-MARKS',
    ].join('\n');

  it('accepts a block without the optional criterion', () => {
    expect(parseMarksBlocks(block(''), expected).tasks).toEqual([
      { taskId: MONO_ID, ok: true, marks },
    ]);
  });

  it('reads the optional criterion when it is there', () => {
    expect(parseMarksBlocks(block('phonological-control: 6.5'), expected).tasks).toEqual([
      { taskId: MONO_ID, ok: true, marks: { ...marks, 'phonological-control': 6.5 } },
    ]);
  });

  it('reports an invalid band for the optional criterion', () => {
    expect(parseMarksBlocks(block('phonological-control: 6'), expected).tasks).toEqual([
      {
        taskId: MONO_ID,
        ok: false,
        partial: marks,
        errors: [{ code: 'invalid-band', criterion: 'phonological-control', value: '6' }],
      },
    ]);
  });

  it('ignores the optional criterion when the task does not expect it', () => {
    const plain: readonly ExpectedTask[] = [{ taskId: MONO_ID, criteria: MONOLOGUE }];
    expect(parseMarksBlocks(block('phonological-control: 6.5'), plain).tasks).toEqual([
      { taskId: MONO_ID, ok: true, marks },
    ]);
  });
});
