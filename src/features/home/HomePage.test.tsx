import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Activity } from '../../domain/types';
import { ACTIVITIES } from '../../domain/types';
import { attempt } from '../../test/progressFixtures';
import { deckFixture } from '../../test/fixtures/vocabulary/decks';
import { vocabularyOf } from '../../test/fixtures/vocabulary/vocabulary';
import { renderRoute } from '../../test/renderRoute';
import { HomePage } from './HomePage';
import { SkillGrid } from './SkillGrid';
import { TodayCard, type TodayCardProps } from './TodayCard';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** 3 Dec 2026 at 15:00 local time: an afternoon. */
function afternoon() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 3, 15));
}

async function renderHome(settings: { displayName?: string; examDate?: string } = {}) {
  const repos = createMemoryRepositories();
  await repos.settings.update(settings);
  return renderRoute({ path: '/', routes: { '/': <HomePage /> }, repos });
}

describe('greeting', () => {
  it('greets by name and counts the days to the exam', async () => {
    afternoon();
    await renderHome({ displayName: 'Jorge', examDate: '2026-12-15' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Good afternoon, Jorge' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('12 days until your exam')).toBeInTheDocument();
  });

  it('says when the exam is today', async () => {
    afternoon();
    await renderHome({ examDate: '2026-12-03' });
    expect(await screen.findByText('Your exam is today')).toBeInTheDocument();
  });

  it('without a name or a date: the greeting alone and no line about the exam', async () => {
    afternoon();
    await renderHome();
    await screen.findByRole('heading', { name: 'Your skills' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Good afternoon$/);
    expect(screen.queryByText(/your exam/)).not.toBeInTheDocument();
  });

  it('a past exam date shows no line', async () => {
    afternoon();
    await renderHome({ examDate: '2026-12-02' });
    await screen.findByRole('heading', { name: 'Your skills' });
    expect(screen.queryByText(/your exam/)).not.toBeInTheDocument();
  });
});

describe('the page', () => {
  it('links the cards due today to Vocabulary', async () => {
    const repos = createMemoryRepositories();
    await repos.settings.update({ vocab: { activeTopics: { B1: ['work'] } } });
    renderRoute({
      path: '/',
      routes: { '/': <HomePage /> },
      repos,
      vocabulary: vocabularyOf(deckFixture()),
    });
    const today = await screen.findByRole('region', { name: 'For today' });
    expect(await within(today).findByText('2 cards to review')).toBeInTheDocument();
    expect(within(today).getByRole('link', { name: 'Review' })).toHaveAttribute(
      'href',
      '/vocabulary',
    );
  });

  it('an empty profile: nothing due, a first-task invitation and five skills without data', async () => {
    await renderHome();
    const today = await screen.findByRole('region', { name: 'For today' });
    expect(await within(today).findByText('Nothing to review today')).toBeInTheDocument();
    expect(within(today).getByRole('link', { name: 'Start practising' })).toHaveAttribute(
      'href',
      '/practice',
    );
    expect(within(today).getByRole('link', { name: 'Start a mock exam' })).toHaveAttribute(
      'href',
      '/mock',
    );
    const skills = screen.getByRole('list', { name: 'Your skills' });
    expect(within(skills).getAllByRole('listitem')).toHaveLength(5);
    expect(within(skills).getAllByRole('img', { name: 'No mark yet, pass mark 5' })).toHaveLength(
      5,
    );
  });

  it('shows the weakest skill from the attempts', async () => {
    const repos = createMemoryRepositories();
    await repos.attempts.save(attempt({ id: 'l', activity: 'listening', sectionMark: 3.5 }));
    renderRoute({ path: '/', routes: { '/': <HomePage /> }, repos });
    const today = await screen.findByRole('region', { name: 'For today' });
    expect(await within(today).findByText('Weakest skill')).toBeInTheDocument();
    expect(within(today).getByRole('link', { name: 'Weakest skill: Listening' })).toHaveAttribute(
      'href',
      '/listening',
    );
  });

  it('only a reading attempt: the next skill is not practised yet', async () => {
    const repos = createMemoryRepositories();
    await repos.attempts.save(attempt({ id: 'r', activity: 'reading', sectionMark: 8 }));
    renderRoute({ path: '/', routes: { '/': <HomePage /> }, repos });
    const link = await screen.findByRole('link', { name: 'Not practised yet: Listening' });
    expect(link).toHaveAttribute('href', '/listening');
    expect(screen.queryByText('Waiting for marks')).not.toBeInTheDocument();
    const skills = screen.getByRole('list', { name: 'Your skills' });
    expect(within(skills).queryByText('pending')).not.toBeInTheDocument();
    // the tiles of the skills never practised say so, in the same words as the focus row
    expect(within(skills).getAllByText('Not practised yet')).toHaveLength(4);
  });

  it('a writing section without marks is waiting for them', async () => {
    const repos = createMemoryRepositories();
    await repos.attempts.save(attempt({ id: 'r', activity: 'reading', sectionMark: 8 }));
    await repos.attempts.save(attempt({ id: 'l', activity: 'listening', sectionMark: 8 }));
    await repos.attempts.save(attempt({ id: 'w', activity: 'writing', tasks: [] }));
    renderRoute({ path: '/', routes: { '/': <HomePage /> }, repos });
    expect(await screen.findByText('Waiting for marks')).toBeInTheDocument();
    const today = screen.getByRole('region', { name: 'For today' });
    expect(within(today).getByRole('link', { name: 'Waiting for marks: Writing' })).toHaveAttribute(
      'href',
      '/writing',
    );
  });

  it('a load failure shows the error with a retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const repos = createMemoryRepositories();
    vi.spyOn(repos.mockExams, 'listRecent').mockRejectedValueOnce(new Error('broken'));
    renderRoute({ path: '/', routes: { '/': <HomePage /> }, repos });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });
});

describe('TodayCard', () => {
  const base: TodayCardProps = { dueCount: 0, focus: 'no-data', lastMock: null };

  function renderCard(props: Partial<TodayCardProps>) {
    render(
      <MemoryRouter>
        <TodayCard data={{ ...base, ...props }} />
      </MemoryRouter>,
    );
  }

  it('while loading: a status line in the same card', () => {
    render(
      <MemoryRouter>
        <TodayCard />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
  });

  it('14 cards due: a Review link to Vocabulary', () => {
    renderCard({ dueCount: 14 });
    expect(screen.getByText('14 cards to review')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/vocabulary');
  });

  it('cards due that could not load: an inline retry, the rest of the card stays', async () => {
    const dueRetry = vi.fn();
    renderCard({ dueCount: 'error', dueRetry });
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the cards for today.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(dueRetry).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Start a mock exam' })).toBeInTheDocument();
  });

  it('nothing due: says so, with no Review link', () => {
    renderCard({ dueCount: 0 });
    expect(screen.getByText('Nothing to review today')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Review' })).not.toBeInTheDocument();
  });

  it('focus low: the weakest skill, linked to its screen', () => {
    renderCard({ focus: { kind: 'low', activity: 'listening' } });
    expect(screen.getByText('Weakest skill')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Weakest skill: Listening' })).toHaveAttribute(
      'href',
      '/listening',
    );
  });

  it('focus pending: the skill waiting for its marks, linked to its screen', () => {
    renderCard({ focus: { kind: 'pending', activity: 'writing' } });
    expect(screen.getByText('Waiting for marks')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Waiting for marks: Writing' })).toHaveAttribute(
      'href',
      '/writing',
    );
  });

  it('focus untried: the skill not practised yet, linked to its screen', () => {
    renderCard({ focus: { kind: 'untried', activity: 'speaking' } });
    expect(screen.getByText('Not practised yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Not practised yet: Speaking' })).toHaveAttribute(
      'href',
      '/speaking',
    );
  });

  it('focus no-data: an invitation to do a first task', () => {
    renderCard({ focus: 'no-data' });
    expect(screen.getByText('Do a first task to see how you are doing')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start practising' })).toHaveAttribute(
      'href',
      '/practice',
    );
  });

  it('focus all-good: above the pass mark in everything', () => {
    renderCard({ focus: 'all-good' });
    expect(screen.getByText('You are above the pass mark in every skill')).toBeInTheDocument();
  });

  it('a mock exam in progress links to continue it', () => {
    renderCard({ lastMock: { status: 'in-progress', id: 'm1' } });
    expect(screen.getByText('In progress')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/mock/m1');
  });

  it.each([
    [true, 'Pass'],
    [false, 'Fail'],
    ['pending', 'Marks pending'],
  ] as const)('a finished mock exam (passed: %s) links to its result', (passed, label) => {
    renderCard({ lastMock: { status: 'completed', id: 'm1', passed } });
    expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', '/mock/m1');
  });

  it('no mock exam yet: a link to start one', () => {
    renderCard({ lastMock: null });
    expect(screen.getByRole('link', { name: 'Start a mock exam' })).toHaveAttribute(
      'href',
      '/mock',
    );
  });
});

describe('SkillGrid', () => {
  it('shows the five skills with their mark bar; mediation takes two columns', () => {
    const marks: Record<Activity, number | 'pending' | null> = {
      reading: 7.2,
      listening: 4.5,
      writing: 'pending',
      speaking: null,
      mediation: 6,
    };
    render(
      <MemoryRouter>
        <SkillGrid marks={marks} minPerActivity={5} />
      </MemoryRouter>,
    );
    const items = within(screen.getByRole('list', { name: 'Your skills' })).getAllByRole(
      'listitem',
    );
    expect(items).toHaveLength(ACTIVITIES.length);
    const item = (name: string) => {
      const found = items.find((li) => within(li).queryByText(name));
      if (!found) throw new Error(name);
      return found;
    };
    expect(
      within(item('Reading')).getByRole('img', { name: '7.2 out of 10, pass mark 5' }),
    ).toBeInTheDocument();
    expect(within(item('Reading')).getByRole('link')).toHaveAttribute('href', '/reading');
    expect(
      within(item('Writing')).getByRole('img', { name: 'Mark pending, pass mark 5' }),
    ).toBeInTheDocument();
    expect(
      within(item('Speaking')).getByRole('img', { name: 'No mark yet, pass mark 5' }),
    ).toBeInTheDocument();
    expect(item('Mediation')).toHaveClass('col-span-2');
    expect(item('Reading')).not.toHaveClass('col-span-2');
    expect(item('Reading').querySelector('a')).toHaveClass('bg-skill-reading');
  });
});
