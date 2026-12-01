import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { getExamSpec } from '../../content/examSpecs';
import { taskContentSchema, type GappedTextContent } from '../../content/taskContent';
import { fixtureTask } from '../../test/fixtures/content';
import { GappedTextTask } from './GappedTextTask';

function setup() {
  const task = taskContentSchema.parse(
    fixtureTask('b1-reading-gapped-text-0001'),
  ) as GappedTextContent;
  const taskSpec = getExamSpec('B1').activities.reading.tasks.find((s) => s.id === task.slot)!;
  const view = render(
    <GappedTextTask task={task} taskSpec={taskSpec} answers={{}} onChange={() => {}} />,
  );
  return { task, view };
}

it('labels every gap option with its letter and sentence, so native pickers show the text', () => {
  const { task } = setup();
  const firstGap = screen.getAllByRole('combobox')[0]!;
  for (const candidate of task.candidates) {
    expect(
      within(firstGap).getByRole('option', { name: `${candidate.id} — ${candidate.text}` }),
    ).toBeInTheDocument();
  }
});

it('keeps the gap selects labelled for assistive technology', () => {
  const { task } = setup();
  expect(screen.getAllByRole('combobox')).toHaveLength(task.items.length);
  expect(screen.getAllByRole('combobox', { name: /Gap/ })).toHaveLength(task.items.length);
});

it('puts the candidate list before the text in reading order', () => {
  const { view } = setup();
  const list = view.container.querySelector('section[aria-label]')!;
  const select = screen.getAllByRole('combobox')[0]!;
  expect(list.compareDocumentPosition(select) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('shows the stimulus title above the text', () => {
  const { task } = setup();
  const title = task.stimulus?.kind === 'text' ? task.stimulus.title : undefined;
  expect(title).toBeTruthy();
  expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
});
