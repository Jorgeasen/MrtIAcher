import type { TaskSpec } from '../content/examSpec';
import { ANCHOR_KEYS } from '../content/rubric';
import type { Rubric } from '../content/rubric';
import type { WritingTaskContent } from '../content/writingContent';
import { ANCHOR_BANDS, BANDS, CRITERION_IDS } from '../domain/grading';
import type { CriterionId } from '../domain/grading';
import type { Level } from '../domain/types';
import { countWords } from '../domain/wordCount';
import { formatMarksBlock } from './marksBlock';

// El paquete es un documento para Claude, no texto de la app: va en inglés aquí, no en i18n.

/** Nombres en inglés de los criterios para el paquete (el id va al lado y en el bloque de notas). */
export const CRITERION_NAMES: Record<CriterionId, string> = {
  'task-fulfilment': 'Task fulfilment',
  organisation: 'Organisation',
  range: 'Range and variety',
  accuracy: 'Accuracy',
  interaction: 'Interaction',
  'phonological-control': 'Phonological control',
  'mediation-task': 'Mediation: task fulfilment',
  'mediation-strategies': 'Mediation strategies',
};

export interface PackageTask {
  content: WritingTaskContent;
  taskSpec: TaskSpec;
  criteria: { own: CriterionId[]; mediation: CriterionId[] };
  text?: string;
  medium: 'typed' | 'paper';
}

const TYPE_NAMES: Record<WritingTaskContent['type'], string> = {
  'written-production': 'Written production',
  'written-coproduction-mediation': 'Written coproduction with mediation',
};

const BAND_PLACEHOLDER = '<band>';

function list(values: readonly (string | number)[], last = 'and'): string {
  if (values.length <= 1) return values.join('');
  return `${values.slice(0, -1).join(', ')} ${last} ${values[values.length - 1]}`;
}

function taskCriteria(task: PackageTask): CriterionId[] {
  return [...task.criteria.own, ...task.criteria.mediation];
}

function roleSection(level: Level, taskCount: number): string {
  const tasks =
    taskCount === 1
      ? 'This package contains one writing task.'
      : `This package contains ${taskCount} writing tasks from one exam section. Mark each task on its own.`;
  return [
    `You are an examiner of the certification exams (PEC) of the Escuelas Oficiales de Idiomas (EOI) of Andalucía, English, level ${level}.`,
    `You are the single marker of this candidate's writing: give one band per criterion, using the rubric below as an official examiner would, and judge the text against what is expected at ${level}.`,
    tasks,
  ].join('\n');
}

function inputMessage(
  task: Extract<WritingTaskContent, { type: 'written-coproduction-mediation' }>,
): string[] {
  const { input } = task;
  const lines = [
    input.kind === 'email'
      ? `Input message (email from ${input.from}):`
      : `Input message (chat message from ${input.from}):`,
  ];
  if (input.subject !== undefined) lines.push(`Subject: ${input.subject}`);
  lines.push(input.body);
  return lines;
}

function infographic(
  task: Extract<WritingTaskContent, { type: 'written-coproduction-mediation' }>,
): string[] {
  const { title, source, sections } = task.infographic;
  const lines = [`Infographic (text version): "${title}" (source: ${source})`];
  for (const section of sections) {
    lines.push(`- ${section.heading}`);
    for (const fact of section.facts) lines.push(`  - ${fact}`);
  }
  return lines;
}

const ORDINALS = ['1st', '2nd', '3rd'];

/** Position of a paper task among the paper tasks: its photo is the Nth one attached. */
interface PhotoSlot {
  position: number;
  total: number;
}

function photoName({ position, total }: PhotoSlot): string {
  if (total === 1) return 'the attached photo';
  return `the ${ORDINALS[position] ?? `${position + 1}th`} attached photo`;
}

function candidateText(task: PackageTask, index: number, photo: PhotoSlot): string[] {
  if (task.medium === 'paper') {
    const label = `Task ${index + 1}`;
    const where = photo.total === 1 ? photoName(photo) : `${photoName(photo)} (${label})`;
    return [
      `The candidate's handwritten text for ${label} (${task.content.id}) is in ${where}. Estimate its word count and check it against the word range.`,
    ];
  }
  const text = task.text ?? '';
  return [
    `Candidate's text (${countWords(text)} words, counted by the app):`,
    '----- BEGIN CANDIDATE TEXT -----',
    text,
    '----- END CANDIDATE TEXT -----',
  ];
}

function taskSection(task: PackageTask, index: number, tasks: readonly PackageTask[]): string {
  const total = tasks.length;
  const photo = {
    position: tasks.slice(0, index).filter((t) => t.medium === 'paper').length,
    total: tasks.filter((t) => t.medium === 'paper').length,
  };
  const { content, taskSpec } = task;
  const lines = [
    `=== TASK ${index + 1} of ${total}: ${content.id} ===`,
    `Type: ${TYPE_NAMES[content.type]}`,
    `Title: ${content.title}`,
    `Instructions: ${content.instructions}`,
    'The text must cover these three points:',
    ...content.points.map((point, i) => `${i + 1}. ${point}`),
  ];
  if (taskSpec.wordsMin !== undefined && taskSpec.wordsMax !== undefined) {
    lines.push(`Word range: ${taskSpec.wordsMin}-${taskSpec.wordsMax} words.`);
  }
  if (content.type === 'written-coproduction-mediation') {
    lines.push('', ...inputMessage(content), '', ...infographic(content), '');
    lines.push(`Mediation focus: ${content.mediationFocus}`);
    if (content.mediationKey !== undefined) {
      lines.push(`Mediation key (for the marker only): ${content.mediationKey}`);
    }
  }
  lines.push('', ...candidateText(task, index, photo), '');
  lines.push(
    `Criteria for this task: ${taskCriteria(task)
      .map((id) => `${CRITERION_NAMES[id]} (${id})`)
      .join(', ')}.`,
  );
  if (task.criteria.mediation.length > 0) {
    lines.push(
      'The same text is also marked for written mediation: how well the candidate relays the information from the input and the infographic to the reader, following the mediation focus (and the mediation key, when one is given).',
    );
  }
  return lines.join('\n');
}

function rubricSection(rubric: Rubric, criteria: readonly CriterionId[]): string {
  const between = (band: number, upper: number, lower: number) =>
    `${band} (between ${upper} and ${lower})`;
  const lines = [
    'RUBRIC',
    `Band scale for every criterion: ${BANDS.join(', ')}. Use only these ten values.`,
    `Descriptors are given for the anchor bands ${list(ANCHOR_BANDS)}. When a text falls between two anchors, use the band between them: ${list(
      [between(9, 10, 8), between(7, 8, 6.5), between(5, 6.5, 4), between(2.5, 4, 1)],
    )}.`,
    'Band 0 is one verdict on the whole text: it is not good enough even for band 1, or it ignores the task. A 0 in one of the four writing criteria normally means 0 in all four. The two mediation criteria are judged separately: a reply that uses nothing from the source can get 0 in mediation and still be marked normally for writing.',
    'A text clearly outside the word range must be reflected in Task fulfilment, as its descriptors say; for a handwritten text, estimate the word count from the photo.',
  ];
  for (const id of criteria) {
    const criterion = rubric.criteria[id];
    if (!criterion)
      throw new Error(`rubric ${rubric.level} has no descriptors for criterion '${id}'`);
    lines.push('', `${CRITERION_NAMES[id]} (${id})`);
    for (const key of ANCHOR_KEYS) lines.push(`  ${key}: ${criterion.anchors[key]}`);
  }
  return lines.join('\n');
}

function returnSection(tasks: readonly PackageTask[]): string {
  const blocks = tasks.map(
    (task) =>
      '```\n' +
      formatMarksBlock(
        task.content.id,
        Object.fromEntries(taskCriteria(task).map((id) => [id, BAND_PLACEHOLDER])),
      ) +
      '\n```',
  );
  const perTask = tasks.length === 1 ? 'the task' : 'each task';
  return [
    'WHAT TO RETURN',
    `Write your feedback in English. For ${perTask}: the strengths of the text, the main errors each with its correction, and what the candidate should do to reach a higher band in each criterion.`,
    `Then, at the very end of your answer, write one marks block for ${perTask}, exactly in this format, each block inside its own \`\`\` code block so that its line breaks survive copying: one key per line, the task id as given, each criterion id followed by one band from the scale (replace ${BAND_PLACEHOLDER}), and nothing after the last END-MARKS except the closing \`\`\`.`,
    '',
    blocks.join('\n\n'),
  ].join('\n');
}

/** Paquete de corrección en inglés para pegar en claude.ai: uno por intento (una tarea o la sección). */
export function buildWritingPackage(input: {
  level: Level;
  tasks: readonly PackageTask[];
  rubric: Rubric;
}): string {
  const { level, tasks, rubric } = input;
  const used = new Set(tasks.flatMap(taskCriteria));
  const criteria = CRITERION_IDS.filter((id) => used.has(id));
  return (
    [
      roleSection(level, tasks.length),
      ...tasks.map((task, i) => taskSection(task, i, tasks)),
      rubricSection(rubric, criteria),
      returnSection(tasks),
    ].join('\n\n') + '\n'
  );
}
