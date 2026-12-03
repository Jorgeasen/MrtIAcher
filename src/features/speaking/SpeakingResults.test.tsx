import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Band, ExternalGrading } from '../../domain/grading';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { renderRoute } from '../../test/renderRoute';
import { speakingGradingTasks } from './speakingGrading';
import { SpeakingResults } from './SpeakingResults';
import { lookupOf } from '../../test/taskLookup';

const catalog = createContentCatalog({ ...speakingFixtureFiles, ...writingFixtureFiles });
const fixtureTasks = lookupOf({ ...speakingFixtureFiles, ...writingFixtureFiles });
const MONOLOGUE = 'b1-speaking-oral-monologue-0001';
const DIALOGUE = 'b1-speaking-oral-dialogue-0001';
const MEDIATION = 'b1-mediation-oral-mediation-0001';
const COPRODUCTION = 'b1-writing-written-coproduction-mediation-0001';

const all = (band: Band): ExternalGrading => ({
  status: 'graded',
  marks: {
    'task-fulfilment': band,
    organisation: band,
    interaction: band,
    'phonological-control': band,
    range: band,
    accuracy: band,
  },
  selfAssessed: ['phonological-control'],
  feedback: 'Keep going.',
});

function section(gradings: (ExternalGrading | undefined)[]): Attempt {
  return {
    id: 'att-1',
    mode: 'section',
    level: 'B1',
    activity: 'speaking',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: [MONOLOGUE, DIALOGUE, MEDIATION].map((taskId, i) => ({
      taskId,
      answers: {},
      plays: 0,
      grading: gradings[i] ?? { status: 'pending', marks: {} },
    })),
  };
}

const oral: ExternalGrading = {
  status: 'graded',
  marks: { 'mediation-task': 8, 'mediation-strategies': 8 },
};

async function show(attempt: Attempt, writtenMediation?: [Band, Band]) {
  const repos = createMemoryRepositories();
  if (writtenMediation) {
    await repos.attempts.save({
      id: 'w-1',
      mode: 'task',
      level: 'B1',
      activity: 'writing',
      status: 'completed',
      startedAt: 1,
      finishedAt: 3,
      tasks: [
        {
          taskId: COPRODUCTION,
          answers: {},
          plays: 0,
          grading: {
            status: 'graded',
            marks: {
              'task-fulfilment': 5,
              organisation: 5,
              range: 5,
              accuracy: 5,
              'mediation-task': writtenMediation[0],
              'mediation-strategies': writtenMediation[1],
            },
          },
        },
      ],
    });
  }
  const tasks = speakingGradingTasks(attempt, fixtureTasks);
  if (!tasks) throw new Error('fixtures');
  renderRoute({
    path: '/',
    routes: { '/': <SpeakingResults attempt={attempt} tasks={tasks} /> },
    catalog,
    repos,
  });
}

it('shows /50 and /100 per part, speaking /200 with its mark, and the mediation marks', async () => {
  await show(section([all(8), all(7), oral]), [7, 7]);
  const mono = screen.getByRole('region', { name: 'Weekends' });
  expect(within(mono).getByText('Total: 40/50')).toBeInTheDocument();
  expect(within(mono).getByText('Counted twice (two examiners): 80/100')).toBeInTheDocument();
  expect(within(mono).getByText('Phonological control: 8 (self-assessed)')).toBeInTheDocument();
  expect(within(mono).queryByText('Interaction: 8')).toBeNull();
  const dialogue = screen.getByRole('region', { name: 'A party for a friend' });
  expect(within(dialogue).getByText('Interaction: 7')).toBeInTheDocument();
  expect(within(dialogue).getByText('Counted twice (two examiners): 70/100')).toBeInTheDocument();

  expect(screen.getByText('Speaking: 150/200')).toBeInTheDocument();
  expect(screen.getByText('Speaking mark: 7.5 / 10')).toBeInTheDocument();
  expect(screen.getByText('Pass mark reached (≥ 5)')).toBeInTheDocument();

  const med = screen.getByRole('region', { name: 'The new swimming pool' });
  expect(within(med).getByText('Oral mediation: 16/20')).toBeInTheDocument();
  expect(await screen.findByText('Latest written mediation: 14/20')).toBeInTheDocument();
  expect(screen.getByText('Mediation mark (orientative): 7.5 / 10')).toBeInTheDocument();
});

it('says Pending while any part is missing', async () => {
  await show(section([all(8), { status: 'pending', marks: { range: 8 } }, undefined]));
  const dialogue = screen.getByRole('region', { name: 'A party for a friend' });
  expect(within(dialogue).getByText('Pending')).toBeInTheDocument();
  expect(screen.getByText('Speaking mark: Pending')).toBeInTheDocument();
  expect(await screen.findByText('Mediation mark (orientative): Pending')).toBeInTheDocument();
  expect(screen.getByText('No written mediation has been marked yet.')).toBeInTheDocument();
});
