import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import type { Attempt, TaskAttempt } from '../../data/attempts';
import { initI18n } from '../../i18n';
import type { Band, CriterionId, ExternalGrading } from '../../domain/grading';
import type { GradingTask } from '../grading/gradingHelpers';
import { WritingResults } from './WritingResults';

const P = 'b1-writing-written-production-0001';
const C = 'b1-writing-written-coproduction-mediation-0001';
const OWN: CriterionId[] = ['task-fulfilment', 'organisation', 'range', 'accuracy'];

const TASKS: GradingTask[] = [
  { taskId: P, title: 'A new hobby', own: OWN, ownMax: 40, mediation: [], mediationMax: 0 },
  {
    taskId: C,
    title: 'Getting to the city centre',
    own: OWN,
    ownMax: 40,
    mediation: ['mediation-task', 'mediation-strategies'],
    mediationMax: 20,
  },
];

function graded(marks: Partial<Record<CriterionId, Band>>, feedback?: string): ExternalGrading {
  return {
    status: 'graded',
    marks,
    source: 'parsed',
    gradedAt: 5,
    ...(feedback ? { feedback } : {}),
  };
}

function entry(taskId: string, grading: ExternalGrading): TaskAttempt {
  return { taskId, answers: {}, plays: 0, text: 'x', medium: 'typed', grading };
}

function attempt(mode: Attempt['mode'], tasks: TaskAttempt[]): Attempt {
  return {
    id: 'a',
    mode,
    level: 'B1',
    activity: 'writing',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks,
  };
}

const P_MARKS = { 'task-fulfilment': 7, organisation: 6.5, range: 5, accuracy: 8 } as const; // 26.5
const C_MARKS = {
  'task-fulfilment': 9,
  organisation: 8,
  range: 7,
  accuracy: 6.5,
  'mediation-task': 5,
  'mediation-strategies': 4,
} as const; // 30.5 + 9

it('shows the bands, the task totals and the section mark with the pass check', async () => {
  render(
    <WritingResults
      attempt={attempt('section', [
        entry(P, graded(P_MARKS, 'Nice blog post.')),
        entry(C, graded(C_MARKS, 'Nice blog post.')),
      ])}
      tasks={TASKS}
    />,
  );
  const first = screen.getByRole('region', { name: 'A new hobby' });
  expect(within(first).getByText('Organisation: 6.5')).toBeInTheDocument();
  expect(within(first).getByText('Total: 26.5/40')).toBeInTheDocument();
  expect(within(first).queryByText(/\/20/)).not.toBeInTheDocument();

  const second = screen.getByRole('region', { name: 'Getting to the city centre' });
  expect(within(second).getByText('Total: 30.5/40')).toBeInTheDocument();
  expect(within(second).getByText('Mediation strategies: 4')).toBeInTheDocument();
  expect(within(second).getByText('Written mediation: 9/20')).toBeInTheDocument();
  expect(
    within(second).getByText('Mediation activity mark: pending until oral mediation is available'),
  ).toBeInTheDocument();

  // (26.5 + 30.5) / 80 × 10 = 7.125 → 7.1
  expect(screen.getByText('Section mark: 7.1 / 10')).toBeInTheDocument();
  expect(screen.getByText('Pass mark reached (≥ 5)')).toBeInTheDocument();

  const summary = within(first).getByText("Claude's feedback");
  const details = summary.closest('details');
  expect(details).not.toHaveAttribute('open');
  await userEvent.click(summary);
  expect(details).toHaveAttribute('open');
  expect(within(first).getByText('Nice blog post.')).toBeInTheDocument();
});

it('shows Pending instead of the section mark while a task is not graded', () => {
  render(
    <WritingResults
      attempt={attempt('section', [
        entry(P, graded(P_MARKS)),
        entry(C, { status: 'pending', marks: {} }),
      ])}
      tasks={TASKS}
    />,
  );
  expect(screen.getByText('Section mark: Pending')).toBeInTheDocument();
  expect(screen.queryByText(/Pass mark|Below/)).not.toBeInTheDocument();
  const second = screen.getByRole('region', { name: 'Getting to the city centre' });
  expect(within(second).getByText('Pending')).toBeInTheDocument();
  expect(within(second).queryByText(/Total/)).not.toBeInTheDocument();
  expect(within(second).queryByText("Claude's feedback")).not.toBeInTheDocument();
});

it('says when the section mark is below the minimum', () => {
  const low = { 'task-fulfilment': 2.5, organisation: 2.5, range: 1, accuracy: 0 } as const;
  render(
    <WritingResults
      attempt={attempt('section', [
        entry(P, graded(low)),
        entry(C, graded({ ...low, 'mediation-task': 0, 'mediation-strategies': 0 })),
      ])}
      tasks={TASKS}
    />,
  );
  // 12 / 80 × 10 = 1.5
  expect(screen.getByText('Section mark: 1.5 / 10')).toBeInTheDocument();
  expect(screen.getByText('Below 5')).toBeInTheDocument();
});

it('shows one practice task without a section mark', () => {
  render(
    <WritingResults
      attempt={attempt('task', [entry(C, graded(C_MARKS))])}
      tasks={TASKS.slice(1)}
    />,
  );
  expect(screen.getByText('Total: 30.5/40')).toBeInTheDocument();
  expect(screen.getByText('Written mediation: 9/20')).toBeInTheDocument();
  expect(screen.queryByText(/Section mark/)).not.toBeInTheDocument();
});

it('writes decimal bands the Spanish way in Spanish', async () => {
  await initI18n('es');
  render(
    <WritingResults
      attempt={attempt('task', [entry(P, graded(P_MARKS))])}
      tasks={TASKS.slice(0, 1)}
    />,
  );
  expect(screen.getByText('Organización del texto: 6,5')).toBeInTheDocument();
});
