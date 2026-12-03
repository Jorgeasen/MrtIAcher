import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { WordCounter } from './WordCounter';
import { writingTaskSpec } from './writingHelpers';
import { WritingTaskView } from './WritingTaskView';
import { lookupOf } from '../../test/taskLookup';

const fixtureTasks = lookupOf(writingFixtureFiles);

function load(id: string) {
  const task = fixtureTasks.getWriting(id);
  const spec = task && writingTaskSpec(task.level, task.slot);
  if (!task || !spec) throw new Error('fixture');
  return { task, spec };
}

const production = load('b1-writing-written-production-0001');
const coproduction = load('b1-writing-written-coproduction-mediation-0001');

it('shows the instructions and the three points', () => {
  render(<WritingTaskView {...production} text="" medium="typed" onChange={() => {}} />);
  // The title is the page header's, not the view's.
  expect(screen.queryByRole('heading', { name: 'A new hobby' })).toBeNull();
  expect(screen.getByText(/Write a post for your school blog/)).toBeInTheDocument();
  expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(
    production.task.points,
  );
  expect(screen.queryByText('Message')).not.toBeInTheDocument();
});

it('shows the message and the infographic of a coproduction', () => {
  render(<WritingTaskView {...coproduction} text="" medium="typed" onChange={() => {}} />);
  expect(screen.getByText('Message')).toBeInTheDocument();
  expect(screen.getByText('From: Sam')).toBeInTheDocument();
  expect(screen.getByText('Subject: My visit')).toBeInTheDocument();
  expect(screen.getByText(/I arrive at the train station/)).toBeInTheDocument();
  expect(screen.getByText('Infographic')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'City buses' })).toBeInTheDocument();
  expect(screen.getByText('Source: Town Transport Office')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Prices' })).toBeInTheDocument();
  expect(screen.getByText('A day ticket costs 4 euros.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Times' })).toBeInTheDocument();
  expect(screen.getByText('The last bus leaves at midnight.')).toBeInTheDocument();
  expect(screen.getByText(/Tell Sam the price and times/)).toBeInTheDocument();
});

it('never shows the marker-only mediation key to the candidate', () => {
  const { task } = coproduction;
  if (task.type !== 'written-coproduction-mediation' || !task.mediationKey) {
    throw new Error('fixture needs a mediationKey');
  }
  const { container } = render(
    <WritingTaskView {...coproduction} text="" medium="typed" onChange={() => {}} />,
  );
  expect(container.textContent).not.toContain(task.mediationKey);
  expect(container.textContent).not.toContain('Not needed: the day ticket');
});

it('has a text area without the browser corrector that reports every change', async () => {
  const onChange = vi.fn();
  render(<WritingTaskView {...production} text="" medium="typed" onChange={onChange} />);
  const box = screen.getByRole('textbox', { name: 'Your answer' });
  expect(box).toHaveAttribute('spellcheck', 'false');
  expect(box).toHaveAttribute('autocorrect', 'off');
  expect(box).toHaveAttribute('autocapitalize', 'off');
  expect(box).toHaveAttribute('autocomplete', 'off');
  await userEvent.type(box, 'H');
  expect(onChange).toHaveBeenCalledWith('H');
});

it('counts the words against the exam-spec range of the slot', () => {
  render(
    <WritingTaskView {...coproduction} text="one two three" medium="typed" onChange={() => {}} />,
  );
  expect(screen.getByText('3 words · target 100–125')).toBeInTheDocument();
});

it('links the counter to the text area and announces only the range state', () => {
  render(<WritingTaskView {...coproduction} text="one" medium="typed" onChange={() => {}} />);
  const box = screen.getByRole('textbox', { name: 'Your answer' });
  const counterId = box.getAttribute('aria-describedby');
  expect(counterId).toBeTruthy();
  const counter = document.getElementById(counterId ?? '');
  expect(counter).toHaveTextContent('1 word · target 100–125');
  expect(box).toHaveAccessibleDescription(/1 word · target 100–125/);
  const hint = screen.getByText('Below the minimum');
  expect(hint).toHaveAttribute('aria-live', 'polite');
  expect(screen.getByText('1 word · target 100–125')).not.toHaveAttribute('aria-live');
  expect(screen.getByText('1 word · target 100–125').closest('[aria-live]')).toBeNull();
});

it('asks for writing on paper and has no text area in paper mode', () => {
  render(<WritingTaskView {...production} text="" medium="paper" onChange={() => {}} />);
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.getByText(/Write your answer by hand/)).toBeInTheDocument();
  expect(screen.getByText('Target: 125–150 words')).toBeInTheDocument();
});

it.each([
  [87, 'below', 'Below the minimum'],
  [110, 'within', 'Within the range'],
  [130, 'above', 'Above the maximum'],
] as const)('word counter with %i words is %s the range, never blocking', (n, state, hint) => {
  render(<WordCounter text={Array(n).fill('word').join(' ')} min={100} max={125} />);
  const counter = screen.getByText(`${n} words · target 100–125`).closest('[data-state]');
  expect(counter).toHaveAttribute('data-state', state);
  expect(screen.getByText(hint)).toBeInTheDocument();
});

it('word counter uses the singular for one word', () => {
  render(<WordCounter text="hello" min={100} max={125} />);
  expect(screen.getByText('1 word · target 100–125')).toBeInTheDocument();
});
