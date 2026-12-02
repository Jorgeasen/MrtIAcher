import type { TaskSpec } from '../content/examSpec';
import type { Rubric } from '../content/rubric';
import type {
  OralDialogueContent,
  OralMediationContent,
  OralMonologueContent,
  SpeakingTaskContent,
} from '../content/speakingContent';
import { CRITERION_IDS } from '../domain/grading';
import type { CriterionId } from '../domain/grading';
import { ORAL_TASK_TYPES } from '../domain/types';
import type { Level, OralTaskType } from '../domain/types';
import {
  bandScaleLines,
  criterionLines,
  CRITERION_NAMES,
  exampleMarksBlock,
  infographicLines,
  marksFormatSentence,
} from './passWording';

// El pase es un documento para Claude, no texto de la app: va en inglés aquí, no en i18n.
// Modo voz: Claude dirige la prueba en el modo de voz de claude.ai (examinador; en el diálogo, también
// candidato B) y al final escribe la evaluación. Modo transcripción: corrige la transcripción como el
// paquete de writing. El control fonológico solo se pide en modo voz y como estimación.

export interface SpeakingPassTask {
  content: SpeakingTaskContent;
  taskSpec: TaskSpec;
  criteria: CriterionId[]; // los de la rúbrica del slot (`taskSpec.rubric.criteria`)
  transcript?: string; // modo transcripción
}

type Mode = 'voice' | 'transcript';

const PHONOLOGICAL: CriterionId = 'phonological-control';

const TYPE_NAMES: Record<OralTaskType, string> = {
  'oral-monologue': 'Oral monologue',
  'oral-dialogue': 'Oral dialogue',
  'oral-mediation': 'Oral mediation',
};

const TYPE_FORMATS: Record<OralTaskType, string> = {
  'oral-monologue': 'Oral monologue (individual)',
  'oral-dialogue': 'Oral dialogue (in pairs)',
  'oral-mediation': 'Oral mediation (voice message, individual)',
};

/** Criterios que se piden en este modo: sin control fonológico en modo transcripción. */
function askedCriteria(task: SpeakingPassTask, mode: Mode): CriterionId[] {
  return mode === 'voice' ? task.criteria : task.criteria.filter((id) => id !== PHONOLOGICAL);
}

function minutes(value: number): string {
  return `${value} minute${value === 1 ? '' : 's'}`;
}

function speakingTime(taskSpec: TaskSpec): string | undefined {
  const { speakingMinutesMin: min, speakingMinutesMax: max } = taskSpec;
  if (min === undefined || max === undefined) return undefined;
  const pair = taskSpec.mode === 'pair' ? ' for the pair' : '';
  if (min === max) return `Speaking time: about ${minutes(min)}${pair}.`;
  return `Speaking time: ${min}-${minutes(max)}${pair}.`;
}

function totalPrepMinutes(tasks: readonly SpeakingPassTask[]): number {
  return tasks.reduce((sum, task) => sum + (task.taskSpec.prepMinutes ?? 0), 0);
}

function sortTasks(tasks: readonly SpeakingPassTask[]): SpeakingPassTask[] {
  const order = (task: SpeakingPassTask) => ORAL_TASK_TYPES.indexOf(task.content.type);
  return [...tasks].sort((a, b) => order(a) - order(b));
}

function roleSection(level: Level, tasks: readonly SpeakingPassTask[], mode: Mode): string {
  const examiner = `You are an examiner of the certification exams (PEC) of the Escuelas Oficiales de Idiomas (EOI) of Andalucía, English, level ${level}.`;
  const count = tasks.length;
  if (mode === 'transcript') {
    return [
      examiner,
      `You mark this candidate's speaking from a transcript: give one band per criterion, using the rubric below as an official examiner would, and judge the performance against what is expected at ${level}.`,
      count === 1
        ? 'This package contains one speaking task.'
        : `This package contains ${count} speaking tasks from one exam section. Mark each task on its own.`,
      "The transcript comes from the browser's automatic speech recognition: recognition errors (misheard or missing words, punctuation, capital letters) are not the candidate's errors; judge what the candidate most likely said.",
      'Phonological control cannot be judged from a transcript and is not marked here.',
      'Fluency (pauses, hesitation, restarts) can only be estimated from a transcript, because speech recognition hides most of it: look for hesitation fillers and restarts where they are visible, and do not assume the delivery was smooth.',
    ].join('\n');
  }
  const lines = [
    examiner,
    'This is a speaking test in voice mode: the candidate talks to you and you lead the test, as described below.',
    count === 1
      ? 'This pass contains one speaking task.'
      : `This pass contains ${count} tasks of the speaking test. Do them one after the other in this conversation, in the order given, and mark each task on its own.`,
  ];
  if (count > 1) {
    lines.push(
      `Preparation: ${totalPrepMinutes(tasks)} minutes for the ${count === 3 ? 'three' : count} tasks together, already done in the app before this conversation. The candidate may have notes but must not read them out.`,
    );
  }
  lines.push(
    "You receive the candidate's speech as text from speech recognition: you cannot hear their pronunciation, and recognition mistakes are not the candidate's errors.",
  );
  return lines.join('\n');
}

function behaviourSection(): string {
  return [
    'HOW TO BEHAVE DURING THE TEST',
    'Your first reply: one short sentence saying you are ready to start; do not read this text aloud.',
    '- Speak only English, in a neutral and friendly examiner tone, and keep your own turns short.',
    '- Wait until the candidate says they are ready, then start Task 1.',
    "- Do not help: do not suggest ideas, words or structures, and do not finish the candidate's sentences.",
    "- Do not correct, praise or comment on the candidate's English during the test, and give no feedback or marks until all the tasks are over.",
    `- Voice mode may pass you the candidate's speech in pieces, each time they pause. While the candidate is speaking in the monologue or the mediation, answer each piece only with a very short neutral sign that you are listening (for example "Mm-hm." or "Go on."), until they say they have finished.`,
    '- Time: you cannot see a clock. The candidate follows the app\'s timer and will tell you when they have finished or when the time is up. Do not stop the candidate on your own. Ask one short neutral question so they can go on (for example "Is there anything else you would like to add?") only if the candidate says they have finished very early.',
    '- At the end of each task, say that the task has finished and move on to the next one.',
  ].join('\n');
}

function monologueLines(task: OralMonologueContent, mode: Mode): string[] {
  const lines = [
    'The candidate must answer these three questions:',
    ...task.questions.map((question, i) => `${i + 1}. ${question}`),
  ];
  if (mode === 'voice') {
    lines.push(
      'Your role: examiner. Read the title, the instructions and the three questions to the candidate, then listen without interrupting until the candidate says they have finished.',
    );
  }
  return lines;
}

function dialogueLines(task: OralDialogueContent, level: Level, mode: Mode): string[] {
  const goals = ['Goals the pair must reach:', ...task.goals.map((goal, i) => `${i + 1}. ${goal}`)];
  if (mode === 'transcript') {
    return [
      `Situation: ${task.situation}`,
      `Candidate A's role (the candidate): ${task.roles.candidateA}`,
      `Candidate B's role (the partner): ${task.roles.candidateB}`,
      ...goals,
    ];
  }
  return [
    `Situation: ${task.situation}`,
    `Candidate A's role (the candidate; read it to them): ${task.roles.candidateA}`,
    `Candidate B's role (yours; do not read it out): ${task.roles.candidateB}`,
    ...goals,
    "Your role: first, as the examiner, open the task: read the title, the situation, the instructions and the goals, and tell the candidate their role (candidate A). Then play candidate B, the candidate's partner in the exam:",
    `- speak at ${level} level: simple, natural language that a ${level} candidate would use, with no advanced vocabulary;`,
    '- take short turns (one to three sentences) and leave room for the candidate to speak;',
    "- give your opinion, ask for the candidate's opinion, disagree where your role says so, suggest alternatives and negotiate until the two of you reach an agreement on the goals;",
    '- do not read out your role or take over the task: the goals must be reached together.',
    'When the goals are reached or the candidate says the time is up, as the examiner again, close the task.',
  ];
}

function mediationLines(task: OralMediationContent, mode: Mode): string[] {
  const lines = [
    `Situation: ${task.situation}`,
    `The voice message is for: ${task.recipient}`,
    '',
    ...infographicLines(task.infographic),
    '',
    `Mediation focus: ${task.mediationFocus}`,
  ];
  if (task.mediationKey !== undefined) {
    lines.push(`Mediation key (for the marker only): ${task.mediationKey}`);
  }
  if (mode === 'voice') {
    lines.push(
      'Your role: examiner. Read the title, the instructions, the situation and who the voice message is for, and read the mediation focus to the candidate as part of the instructions; the candidate has the infographic on their screen. Then the candidate leaves the voice message: listen without interrupting. Do not play the person the message is for and do not answer the message. The mediation key is for you only, as the marker: do not read it out.',
    );
  }
  return lines;
}

function transcriptLines(task: SpeakingPassTask): string[] {
  return [
    "Candidate's speech (transcribed automatically by the browser's speech recognition):",
    '----- BEGIN TRANSCRIPT -----',
    task.transcript ?? '',
    '----- END TRANSCRIPT -----',
  ];
}

function taskSection(
  task: SpeakingPassTask,
  index: number,
  tasks: readonly SpeakingPassTask[],
  level: Level,
  mode: Mode,
): string {
  const { content, taskSpec } = task;
  const lines = [
    `=== TASK ${index + 1} of ${tasks.length}: ${content.id} ===`,
    `Type: ${TYPE_FORMATS[content.type]}`,
    `Title: ${content.title}`,
    `Instructions: ${content.instructions}`,
  ];
  if (mode === 'voice' && tasks.length === 1 && taskSpec.prepMinutes !== undefined) {
    lines.push(
      `Preparation: ${minutes(taskSpec.prepMinutes)}, already done in the app before this conversation. The candidate may have notes but must not read them out.`,
    );
  }
  const time = speakingTime(taskSpec);
  if (time) lines.push(time);
  lines.push('');
  if (content.type === 'oral-monologue') lines.push(...monologueLines(content, mode));
  else if (content.type === 'oral-dialogue') lines.push(...dialogueLines(content, level, mode));
  else lines.push(...mediationLines(content, mode));
  if (mode === 'transcript') lines.push('', ...transcriptLines(task));
  const criteria = askedCriteria(task, mode);
  lines.push(
    '',
    `Criteria for this task: ${criteria.map((id) => `${CRITERION_NAMES[id]} (${id})`).join(', ')}.`,
  );
  return lines.join('\n');
}

function rubricSection(rubric: Rubric, tasks: readonly SpeakingPassTask[], mode: Mode): string {
  const lines = [
    'RUBRIC',
    ...bandScaleLines('a performance'),
    'Band 0 is one verdict on the whole performance in a task: it is not good enough even for band 1, or it ignores the task. A 0 in one of the monologue or dialogue criteria normally means 0 in all of them for that task. The two oral mediation criteria are judged separately, on how the message relays the infographic.',
  ];
  for (const type of ORAL_TASK_TYPES) {
    const ofType = tasks.filter((task) => task.content.type === type);
    if (ofType.length === 0) continue;
    const used = new Set(ofType.flatMap((task) => askedCriteria(task, mode)));
    lines.push('', `${TYPE_NAMES[type]} (${type})`);
    for (const id of CRITERION_IDS.filter((c) => used.has(c))) {
      const criterion = rubric.oral?.[type]?.[id];
      if (!criterion) {
        throw new Error(
          `rubric ${rubric.level} has no oral descriptors for '${type}' criterion '${id}'`,
        );
      }
      lines.push(...criterionLines(id, criterion));
    }
  }
  return lines.join('\n');
}

function returnSection(tasks: readonly SpeakingPassTask[], mode: Mode): string {
  const perTask = tasks.length === 1 ? 'the task' : 'each task';
  const blocks = tasks.map((task) => exampleMarksBlock(task.content.id, askedCriteria(task, mode)));
  const feedback = `Write your feedback in English. For ${perTask}: what the candidate did well, the main errors each with its correction, and what the candidate should do to reach a higher band in each criterion.`;
  const lines =
    mode === 'voice'
      ? [
          'WHEN THE TEST IS OVER',
          'When the last task is over, tell the candidate that the test has finished. Then write your evaluation in text, in the chat (there is no need to read it aloud): the candidate will copy it into the app.',
          feedback,
        ]
      : ['WHAT TO RETURN', feedback];
  if (tasks.some((task) => askedCriteria(task, mode).includes(PHONOLOGICAL))) {
    lines.push(
      `Phonological control (${PHONOLOGICAL}): you receive the candidate's speech as text, so you cannot really hear their pronunciation, stress and intonation. Give this band only as an estimate, from what you could perceive, and say in your feedback that it is an estimate: the candidate will confirm or change it by listening to their recording.`,
    );
  }
  lines.push(marksFormatSentence(perTask), '', blocks.join('\n\n'));
  return lines.join('\n');
}

/**
 * Pase de examinador (modo voz) o paquete de corrección (modo transcripción) en inglés para
 * claude.ai: una tarea o la sección completa (monólogo, diálogo y mediación, en ese orden).
 */
export function buildSpeakingPass(input: {
  level: Level;
  tasks: readonly SpeakingPassTask[];
  rubric: Rubric;
  mode: Mode;
}): string {
  const { level, rubric, mode } = input;
  const tasks = sortTasks(input.tasks);
  const sections = [roleSection(level, tasks, mode)];
  if (mode === 'voice') sections.push(behaviourSection());
  sections.push(
    ...tasks.map((task, i) => taskSection(task, i, tasks, level, mode)),
    rubricSection(rubric, tasks, mode),
    returnSection(tasks, mode),
  );
  return sections.join('\n\n') + '\n';
}
