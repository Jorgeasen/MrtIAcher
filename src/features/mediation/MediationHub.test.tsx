import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { ExternalGrading } from '../../domain/grading';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { renderRoute } from '../../test/renderRoute';
import { MediationHub } from './MediationHub';

const catalog = createContentCatalog({ ...speakingFixtureFiles, ...writingFixtureFiles });

function done(
  id: string,
  activity: Attempt['activity'],
  taskId: string,
  grading: ExternalGrading,
): Attempt {
  return {
    id,
    mode: 'task',
    level: 'B1',
    activity,
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: [{ taskId, answers: {}, plays: 0, grading }],
  };
}

async function open(attempts: Attempt[] = []) {
  const repos = createMemoryRepositories();
  for (const a of attempts) await repos.attempts.save(a);
  renderRoute({ path: '/mediation', routes: { '/mediation': <MediationHub /> }, catalog, repos });
  await screen.findByRole('heading', { level: 1, name: 'Mediation' });
}

it('links to written and oral mediation practice', async () => {
  await open();
  expect(screen.getByRole('link', { name: /Written mediation/ })).toHaveAttribute(
    'href',
    '/writing',
  );
  expect(screen.getByRole('link', { name: /Oral mediation/ })).toHaveAttribute('href', '/speaking');
  expect(await screen.findByText('Mediation mark (orientative): Pending')).toBeInTheDocument();
});

it('shows the latest combined mark from the newest oral and written mediation', async () => {
  await open([
    done('s', 'speaking', 'b1-mediation-oral-mediation-0001', {
      status: 'graded',
      marks: { 'mediation-task': 8, 'mediation-strategies': 8 },
    }),
    done('w', 'writing', 'b1-writing-written-coproduction-mediation-0001', {
      status: 'graded',
      marks: {
        'task-fulfilment': 5,
        organisation: 5,
        range: 5,
        accuracy: 5,
        'mediation-task': 7,
        'mediation-strategies': 7,
      },
    }),
  ]);
  expect(await screen.findByText('Mediation mark (orientative): 7.5 / 10')).toBeInTheDocument();
  expect(screen.getByText('Latest oral mediation: 16/20')).toBeInTheDocument();
  expect(screen.getByText('Latest written mediation: 14/20')).toBeInTheDocument();
});
