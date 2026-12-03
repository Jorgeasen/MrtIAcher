import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { MockExam } from '../../data/mockExams';
import type { Repositories } from '../../data/repositories';
import { fixtureFiles } from '../../test/fixtures/content';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { renderApp } from '../../test/renderApp';
import { newSectionAttempt } from '../section/sectionHelpers';
import { newMockExam } from './mockHelpers';

const catalog = createContentCatalog({
  ...fixtureFiles,
  ...writingFixtureFiles,
  ...speakingFixtureFiles,
});
const T0 = new Date('2026-12-03T10:00:00Z').getTime();
const MIN = 60_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function open(path: string, repos: Repositories = createMemoryRepositories()) {
  window.location.hash = `#${path}`;
  return renderApp({ catalog, repos });
}

async function seed(mock: Partial<MockExam> = {}, attempts: Attempt[] = []) {
  const repos = createMemoryRepositories();
  await repos.mockExams.save({ ...newMockExam('B1', T0, 'm1'), ...mock });
  for (const a of attempts) await repos.attempts.save(a);
  return repos;
}

async function mock(repos: Repositories): Promise<MockExam | undefined> {
  return repos.mockExams.get('m1');
}

it('explains the two parts on /mock and starts a mock exam with Start', async () => {
  const { repos } = open('/mock');
  expect(await screen.findByRole('heading', { name: 'Mock exam' })).toBeInTheDocument();
  expect(screen.getByText(/Written part: reading, listening and writing/)).toBeInTheDocument();
  expect(screen.getByText(/Oral part: speaking/)).toBeInTheDocument();
  await userEvent.click(await screen.findByRole('button', { name: 'Start' }));

  expect(await screen.findByText('Next activity: Reading')).toBeInTheDocument();
  const steps = screen.getByRole('list', { name: 'Activities' });
  expect(
    within(steps)
      .getAllByRole('listitem')
      .map((li) => li.textContent),
  ).toEqual(['1. ReadingNext', '2. ListeningPending', '3. WritingPending', '4. SpeakingPending']);
  const started = await repos.mockExams.getOpen();
  expect(started).toMatchObject({ status: 'written', current: 0, level: 'B1' });
  expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute(
    'href',
    `#/mock/${started?.id}/step/0`,
  );
});

it('disables Start and says why when the level lacks content for a full mock exam', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ targetLevel: 'B2' });
  open('/mock', repos);
  expect(
    await screen.findByText("There isn't enough content for a full mock exam at this level yet."),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
});

it('the "Mock exam" menu entry is no longer "coming soon"', async () => {
  open('/');
  const nav = screen.getByRole('navigation', { name: 'Main navigation' });
  await userEvent.click(within(nav).getByRole('link', { name: 'Mock exam' }));
  expect(await screen.findByRole('button', { name: 'Start' })).toBeInTheDocument();
  expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
});

it('offers to continue the open mock exam or to abandon it after confirmation', async () => {
  const repos = await seed();
  open('/mock', repos);
  expect(await screen.findByText(/You have a mock exam in progress/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '#/mock/m1');

  await userEvent.click(screen.getByRole('button', { name: 'Abandon the mock exam' }));
  expect((await mock(repos))?.status).toBe('written');
  await userEvent.click(screen.getByRole('button', { name: 'Yes, abandon' }));
  expect(await screen.findByRole('button', { name: 'Start' })).toBeInTheDocument();
  expect((await mock(repos))?.status).toBe('abandoned');
});

async function answerAndSubmitReading() {
  await screen.findByLabelText('Item 1');
  await userEvent.click(screen.getByRole('button', { name: 'Submit section' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, submit' }));
}

it('runs a step in mock mode, leaving a loose section alone, and goes back to the mock exam', async () => {
  const loose = newSectionAttempt('B1', 'reading', ['b1-reading-matching-0001'], T0 - MIN);
  const repos = await seed({}, [loose]);
  open('/mock/m1/step/0', repos);
  // The step sits in the section header's crumb, over the page's only h1; no separate banner.
  const crumb = await screen.findByText('Mock exam · activity 1 of 4');
  expect(crumb.closest('header')).not.toBeNull();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(within(crumb.closest('header')!).getByRole('heading', { level: 1 })).toHaveTextContent(
    'Reading',
  );
  // No conflict and no "section in progress": the loose section is not the mock's.
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByLabelText('Item 1');
  expect(screen.getByText('Mock exam · activity 1 of 4 · Task 1 of 3')).toBeInTheDocument();
  expect(screen.queryByText('Mock exam · activity 1 of 4')).not.toBeInTheDocument();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

  const own = await repos.attempts.getInProgressForMock('m1', 'reading');
  expect(own?.mockExamId).toBe('m1');
  expect(own?.mode).toBe('section');
  await waitFor(async () => expect((await mock(repos))?.steps[0]?.attemptId).toBe(own?.id));
  expect((await repos.attempts.getInProgress('reading'))?.id).toBe(loose.id);

  await answerAndSubmitReading();
  expect(await screen.findByText('Next activity: Listening')).toBeInTheDocument();
  expect(screen.queryByText('Section result')).not.toBeInTheDocument();
  const after = await mock(repos);
  expect(after?.current).toBe(1);
  expect(after?.steps[0]).toEqual({ activity: 'reading', attemptId: own?.id });
  expect((await repos.attempts.get(own?.id ?? ''))?.status).toBe('completed');
  expect((await repos.attempts.get(loose.id))?.status).toBe('in-progress');
});

it('resumes the step section after reloading, keeping its clock', async () => {
  const repos = await seed();
  const first = open('/mock/m1/step/0', repos);
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByLabelText('Item 1');
  await userEvent.selectOptions(screen.getByLabelText('Item 1'), 'A');
  first.unmount();

  vi.setSystemTime(T0 + 10 * MIN);
  open('/mock/m1', repos);
  expect(await screen.findByText('Reading is in progress.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'Continue' }));
  expect(await screen.findByText(/section in progress/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('Time left: 50:00')).toBeInTheDocument();
  expect(screen.getByLabelText('Item 1')).toHaveValue('A');
});

it('after discarding a step offers to repeat it (new section) or count it as not taken', async () => {
  const repos = await seed();
  const first = open('/mock/m1/step/0', repos);
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByLabelText('Item 1');
  first.unmount();

  open('/mock/m1/step/0', repos);
  await userEvent.click(await screen.findByRole('button', { name: 'Discard' }));
  expect(await screen.findByText(/Reading was not handed in/)).toBeInTheDocument();
  const discarded = (await mock(repos))?.steps[0]?.attemptId;
  expect((await repos.attempts.get(discarded ?? ''))?.status).toBe('abandoned');
  expect(screen.queryByRole('link', { name: 'Continue' })).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('link', { name: 'Repeat this activity' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByLabelText('Item 1');
  await waitFor(async () => {
    const replaced = (await mock(repos))?.steps[0]?.attemptId;
    expect(replaced).toBeDefined();
    expect(replaced).not.toBe(discarded);
  });
});

it('counts an interrupted step as not taken and moves on', async () => {
  const gone: Attempt = {
    ...newSectionAttempt('B1', 'reading', ['b1-reading-matching-0001'], T0),
    id: 'a1',
    status: 'abandoned',
    mockExamId: 'm1',
  };
  const repos = await seed(
    { steps: newMockExam('B1', T0).steps.map((s, i) => (i === 0 ? { ...s, attemptId: 'a1' } : s)) },
    [gone],
  );
  open('/mock/m1', repos);
  await userEvent.click(await screen.findByRole('button', { name: 'Count it as not taken' }));
  expect(await screen.findByText('Next activity: Listening')).toBeInTheDocument();
  expect(screen.getByText('Not taken')).toBeInTheDocument();
  const after = await mock(repos);
  expect(after?.steps[0]).toEqual({ activity: 'reading', attemptId: 'a1', absent: true });
  expect(after?.current).toBe(1);
});

it('counts a step that was not started as not taken, after confirming', async () => {
  const repos = await seed({ status: 'oral', current: 3 });
  open('/mock/m1', repos);
  expect(await screen.findByText('Next activity: Speaking')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Count it as not taken' }));
  expect(
    screen.getByText(
      'Count this activity as not taken? The mock exam will then be a fail, as at the EOI.',
    ),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Keep it' }));
  expect((await mock(repos))?.steps[3]?.absent).toBeUndefined();

  await userEvent.click(screen.getByRole('button', { name: 'Count it as not taken' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, count it as not taken' }));
  expect(await screen.findByText('Mock exam finished.')).toBeInTheDocument();
  const after = await mock(repos);
  expect(after?.steps[3]).toEqual({ activity: 'speaking', absent: true });
  expect(after?.status).toBe('completed');
});

it('after writing offers the oral part now or another day, then completes with speaking', async () => {
  const repos = await seed({ current: 2 });
  open('/mock/m1/step/2', repos);
  const crumb = await screen.findByText('Mock exam · activity 3 of 4');
  expect(crumb.closest('header')).not.toBeNull();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByText('Mock exam · activity 3 of 4 · Task 1 of 2');
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  await userEvent.click(screen.getByRole('button', { name: 'Hand in' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, hand in' }));

  expect(await screen.findByText(/The written part is finished/)).toBeInTheDocument();
  const pending = await mock(repos);
  expect(pending?.status).toBe('oral-pending');
  expect(pending?.current).toBe(3);
  expect((await repos.attempts.get(pending?.steps[2]?.attemptId ?? ''))?.mode).toBe('section');

  await userEvent.click(screen.getByRole('button', { name: 'Leave it for another day' }));
  expect(await screen.findByText(/You have a mock exam in progress/)).toBeInTheDocument();
  expect((await mock(repos))?.status).toBe('oral-pending');

  await userEvent.click(screen.getByRole('link', { name: 'Continue' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Do the oral part now' }));
  expect(await screen.findByText('Mock exam · activity 4 of 4')).toBeInTheDocument();
  expect((await mock(repos))?.status).toBe('oral');

  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start the conversation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Finished' }));

  expect(await screen.findByText('Mock exam finished.')).toBeInTheDocument();
  const done = await mock(repos);
  expect(done?.status).toBe('completed');
  expect(done?.finishedAt).toBeDefined();
  const speaking = await repos.attempts.get(done?.steps[3]?.attemptId ?? '');
  expect(speaking).toMatchObject({ mode: 'section', status: 'completed', mockExamId: 'm1' });
});

it('sends a step that cannot be opened now back to the mock exam screen', async () => {
  const repos = await seed();
  open('/mock/m1/step/2', repos);
  expect(await screen.findByText('Next activity: Reading')).toBeInTheDocument();
  expect(screen.queryByText(/Mock exam · activity/)).not.toBeInTheDocument();
});
