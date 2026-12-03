import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import { getExamSpec } from '../../content/examSpecs';
import { taskContentSchema } from '../../content/taskContent';
import type { Answers } from '../../domain/taskScoring';
import { b2FixtureFiles, b2ReadingMatching } from '../../test/fixtures/b2';
import { renderApp } from '../../test/renderApp';
import { TaskView } from './TaskView';

function Harness() {
  const task = taskContentSchema.parse(b2ReadingMatching());
  const taskSpec = getExamSpec('B2').activities.reading.tasks.find((s) => s.id === 'reading-2')!;
  const [answers, setAnswers] = useState<Answers>({});
  return (
    <TaskView
      task={task}
      taskSpec={taskSpec}
      answers={answers}
      onChange={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))}
    />
  );
}

it('TaskView renders a listening multiple-choice task with the player and radio options', async () => {
  window.location.hash = '#/listening/practice/b2-listening-multiple-choice-0001';
  renderApp({ catalog: createContentCatalog(b2FixtureFiles) });
  await screen.findByRole('heading', { name: 'Listen and choose' });
  expect(screen.getByRole('button', { name: /play/i })).toBeInTheDocument();
  const groups = screen.getAllByRole('radiogroup');
  expect(groups).toHaveLength(10);
  for (const g of groups) expect(within(g).getAllByRole('radio')).toHaveLength(3);
  await userEvent.click(within(groups[0]!).getAllByRole('radio')[1]!);
  expect(within(groups[0]!).getAllByRole('radio')[1]).toBeChecked();
});

it('TaskView lets reading-2 B2 matching pick the same letter for several items', async () => {
  render(<Harness />);
  expect(screen.getAllByRole('combobox')).toHaveLength(10);
  for (const n of [1, 2, 3]) await userEvent.selectOptions(screen.getByLabelText(`Item ${n}`), 'A');
  for (const n of [1, 2, 3]) expect(screen.getByLabelText(`Item ${n}`)).toHaveValue('A');
  expect(screen.queryByText(/used more than once/)).not.toBeInTheDocument();
});
