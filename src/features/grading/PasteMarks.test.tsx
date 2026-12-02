import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { PasteMarks, type GradingTaskInfo } from './PasteMarks';

const P = 'b1-writing-written-production-0001';
const C = 'b1-writing-written-coproduction-mediation-0001';

const TASKS: GradingTaskInfo[] = [
  {
    taskId: P,
    title: 'A new hobby',
    criteria: ['task-fulfilment', 'organisation', 'range', 'accuracy'],
  },
  {
    taskId: C,
    title: 'Getting to the city centre',
    criteria: [
      'task-fulfilment',
      'organisation',
      'range',
      'accuracy',
      'mediation-task',
      'mediation-strategies',
    ],
  },
];

const GOOD_P = `MRTIACHER-MARKS
task: ${P}
task-fulfilment: 7
organisation: 6.5
range: 5
accuracy: 8
END-MARKS`;

const GOOD_C = `MRTIACHER-MARKS
task: ${C}
task-fulfilment: 9
organisation: 8
range: 7
accuracy: 6,5
mediation-task: 5
mediation-strategies: 4
END-MARKS`;

const BAD_C = `MRTIACHER-MARKS
task: ${C}
task-fulfilment: 9
organisation: 8
range: 11
mediation-task: 5
mediation-strategies: 4
END-MARKS`;

function paste(text: string) {
  // Typing a long answer key by key is slow; a paste is one change.
  fireEvent.change(screen.getByRole('textbox', { name: "Claude's answer" }), {
    target: { value: text },
  });
}

it('previews the marks of every task and saves them only when asked', async () => {
  const onSave = vi.fn(() => Promise.resolve(true));
  render(<PasteMarks tasks={TASKS} onSave={onSave} />);
  const answer = `Well done overall.\n\n${GOOD_P}\n\n${GOOD_C}`;
  paste(answer);
  await userEvent.click(screen.getByRole('button', { name: 'Read marks' }));

  const first = screen.getByRole('region', { name: 'A new hobby' });
  expect(within(first).getByText('Task fulfilment: 7')).toBeInTheDocument();
  expect(within(first).getByText('Organisation: 6.5')).toBeInTheDocument();
  const second = screen.getByRole('region', { name: 'Getting to the city centre' });
  expect(within(second).getByText('Accuracy: 6.5')).toBeInTheDocument();
  expect(within(second).getByText('Mediation strategies: 4')).toBeInTheDocument();
  expect(onSave).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: 'Save marks' }));
  expect(onSave).toHaveBeenCalledWith(
    [
      {
        taskId: P,
        source: 'parsed',
        marks: { 'task-fulfilment': 7, organisation: 6.5, range: 5, accuracy: 8 },
      },
      {
        taskId: C,
        source: 'parsed',
        marks: {
          'task-fulfilment': 9,
          organisation: 8,
          range: 7,
          accuracy: 6.5,
          'mediation-task': 5,
          'mediation-strategies': 4,
        },
      },
    ],
    answer,
  );
  expect(await screen.findByText('Marks saved')).toBeInTheDocument();
});

it('shows the errors of a task that was not read cleanly and opens its manual entry', async () => {
  const onSave = vi.fn(() => Promise.resolve(true));
  render(<PasteMarks tasks={TASKS} onSave={onSave} />);
  const answer = `${GOOD_P}\n${BAD_C}`;
  paste(answer);
  await userEvent.click(screen.getByRole('button', { name: 'Read marks' }));

  const second = screen.getByRole('region', { name: 'Getting to the city centre' });
  expect(
    within(second).getByText('Range and variety: “11” is not a valid band.'),
  ).toBeInTheDocument();
  expect(within(second).getByText('Accuracy is missing.')).toBeInTheDocument();
  const manual = within(second).getByRole('group', {
    name: 'Marks for Getting to the city centre',
  });
  expect(within(manual).getByRole('combobox', { name: 'Task fulfilment' })).toHaveValue('9');
  expect(within(manual).getByRole('combobox', { name: 'Range and variety' })).toHaveValue('');
  expect(within(manual).getByRole('combobox', { name: 'Mediation strategies' })).toHaveValue('4');
  expect(onSave).not.toHaveBeenCalled();

  // "Save marks" outside the manual entry only saves the task that was read cleanly.
  const saveParsed = screen
    .getAllByRole('button', { name: 'Save marks' })
    .find((b) => !manual.contains(b));
  if (!saveParsed) throw new Error('no save button for the parsed marks');
  await userEvent.click(saveParsed);
  expect(onSave).toHaveBeenLastCalledWith(
    [
      {
        taskId: P,
        source: 'parsed',
        marks: { 'task-fulfilment': 7, organisation: 6.5, range: 5, accuracy: 8 },
      },
    ],
    answer,
  );

  await userEvent.selectOptions(
    within(manual).getByRole('combobox', { name: 'Range and variety' }),
    '6.5',
  );
  await userEvent.selectOptions(within(manual).getByRole('combobox', { name: 'Accuracy' }), '7');
  await userEvent.click(within(manual).getByRole('button', { name: 'Save marks' }));
  expect(onSave).toHaveBeenLastCalledWith(
    [
      {
        taskId: C,
        source: 'manual',
        marks: {
          'task-fulfilment': 9,
          organisation: 8,
          range: 6.5,
          accuracy: 7,
          'mediation-task': 5,
          'mediation-strategies': 4,
        },
      },
    ],
    answer,
  );
});

it('says when a task has no marks block and warns about marks for other tasks', async () => {
  const onSave = vi.fn(() => Promise.resolve(true));
  render(<PasteMarks tasks={TASKS.slice(0, 1)} onSave={onSave} />);
  paste(GOOD_C.replace(C, 'b2-writing-written-production-0009'));
  await userEvent.click(screen.getByRole('button', { name: 'Read marks' }));
  expect(screen.getByText('No marks block was found for this task.')).toBeInTheDocument();
  expect(
    screen.getByText(
      /not part of this attempt and were ignored: b2-writing-written-production-0009/,
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Marks for A new hobby' })).toBeInTheDocument();
  // Only the manual entry can save: nothing was read cleanly.
  expect(screen.getAllByRole('button', { name: 'Save marks' })).toHaveLength(1);
  expect(onSave).not.toHaveBeenCalled();
});

it('keeps the preview and says so when the save fails', async () => {
  const onSave = vi.fn(() => Promise.resolve(false));
  render(<PasteMarks tasks={TASKS.slice(0, 1)} onSave={onSave} />);
  paste(GOOD_P);
  await userEvent.click(screen.getByRole('button', { name: 'Read marks' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save marks' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The marks could not be saved');
  expect(screen.getByText('Task fulfilment: 7')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: "Claude's answer" })).toHaveValue(GOOD_P);
});
