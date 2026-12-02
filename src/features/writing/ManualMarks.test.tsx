import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { CriterionId } from '../../domain/grading';
import { ManualMarks } from './ManualMarks';

const CRITERIA: CriterionId[] = [
  'task-fulfilment',
  'organisation',
  'range',
  'accuracy',
  'mediation-task',
  'mediation-strategies',
];

function bandOptions(name: string): string[] {
  const select = screen.getByRole('combobox', { name });
  return within(select)
    .getAllByRole<HTMLOptionElement>('option')
    .map((o) => o.value)
    .filter((v) => v !== '');
}

it('offers one selector per criterion with exactly the ten bands', () => {
  render(<ManualMarks title="Task" criteria={CRITERIA} onSave={() => Promise.resolve(true)} />);
  expect(screen.getAllByRole('combobox')).toHaveLength(6);
  for (const name of ['Task fulfilment', 'Mediation strategies']) {
    expect(bandOptions(name)).toEqual(['10', '9', '8', '7', '6.5', '5', '4', '2.5', '1', '0']);
  }
});

it('needs every criterion before saving and saves the chosen bands with the comment', async () => {
  const onSave = vi.fn(() => Promise.resolve(true));
  render(<ManualMarks title="Task" criteria={CRITERIA.slice(0, 4)} withFeedback onSave={onSave} />);
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Task fulfilment' }), '7');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Organisation' }), '6.5');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Range and variety' }), '5');
  await userEvent.click(screen.getByRole('button', { name: 'Save marks' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Choose a band for every criterion.');
  expect(onSave).not.toHaveBeenCalled();

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Accuracy' }), '0');
  await userEvent.type(screen.getByRole('textbox', { name: 'Comment (optional)' }), 'Too short');
  await userEvent.click(screen.getByRole('button', { name: 'Save marks' }));
  expect(onSave).toHaveBeenCalledWith(
    { 'task-fulfilment': 7, organisation: 6.5, range: 5, accuracy: 0 },
    'Too short',
  );
});

it('starts from the marks it is given and keeps them when the save fails', async () => {
  const onSave = vi.fn(() => Promise.resolve(false));
  render(
    <ManualMarks
      title="Task"
      criteria={CRITERIA.slice(0, 4)}
      initial={{ 'task-fulfilment': 9, organisation: 8, range: 2.5 }}
      onSave={onSave}
    />,
  );
  expect(screen.getByRole('combobox', { name: 'Task fulfilment' })).toHaveValue('9');
  expect(screen.getByRole('combobox', { name: 'Accuracy' })).toHaveValue('');
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Accuracy' }), '1');
  await userEvent.click(screen.getByRole('button', { name: 'Save marks' }));
  expect(onSave).toHaveBeenCalledWith(
    { 'task-fulfilment': 9, organisation: 8, range: 2.5, accuracy: 1 },
    undefined,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('The marks could not be saved');
  expect(screen.getByRole('combobox', { name: 'Accuracy' })).toHaveValue('1');
});

it('starts the comment from the feedback it is given and saves it unchanged', async () => {
  const onSave = vi.fn(() => Promise.resolve(true));
  render(
    <ManualMarks
      title="Task"
      criteria={CRITERIA.slice(0, 4)}
      initial={{ 'task-fulfilment': 9, organisation: 8, range: 2.5, accuracy: 5 }}
      initialFeedback="Claude says: good work."
      withFeedback
      onSave={onSave}
    />,
  );
  expect(screen.getByRole('textbox', { name: 'Comment (optional)' })).toHaveValue(
    'Claude says: good work.',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Save marks' }));
  expect(onSave).toHaveBeenCalledWith(
    { 'task-fulfilment': 9, organisation: 8, range: 2.5, accuracy: 5 },
    'Claude says: good work.',
  );
});
