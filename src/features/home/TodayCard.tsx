import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/buttonClass';
import { Card } from '../../ui/Card';
import { LINK_CLASS } from '../../ui/linkClass';
import { skillTheme } from '../../ui/skills';
import { mockPath } from '../mock/mockHelpers';
import type { HomeFocus, LastMock } from './useHomeView';

export interface TodayCardProps {
  dueCount: number | 'error' | undefined;
  /** Loads the cards due again after an error. */
  dueRetry?: () => void;
  focus: HomeFocus;
  lastMock: LastMock;
}

function Row({ children }: { children: ReactNode }) {
  return (
    <li className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line py-2">
      {children}
    </li>
  );
}

function DueRow({ dueCount, dueRetry }: Pick<TodayCardProps, 'dueCount' | 'dueRetry'>) {
  const { t } = useTranslation();
  if (dueCount === undefined) return <Row>{t('common.loading')}</Row>;
  if (dueCount === 'error') {
    return (
      <Row>
        <span role="alert">{t('home.today.dueError')}</span>
        {dueRetry && (
          <Button variant="quiet" size="sm" onClick={dueRetry}>
            {t('common.retry')}
          </Button>
        )}
      </Row>
    );
  }
  if (dueCount === 0) return <Row>{t('home.today.nothingDue')}</Row>;
  return (
    <Row>
      <span>{t('home.today.due', { count: dueCount })}</span>
      <Link to="/vocabulary" className={buttonClass('primary', 'sm')}>
        {t('home.today.review')}
      </Link>
    </Row>
  );
}

const FOCUS_LABEL = {
  low: 'home.today.weakest',
  pending: 'home.today.waitingFor',
  untried: 'home.today.untried',
} as const;

function FocusRow({ focus }: { focus: HomeFocus }) {
  const { t } = useTranslation();
  if (focus === 'all-good') return <Row>{t('home.today.allGood')}</Row>;
  if (focus === 'no-data') {
    return (
      <Row>
        <span>{t('home.today.noData')}</span>
        <Link to="/practice" className={LINK_CLASS}>
          {t('home.today.firstTask')}
        </Link>
      </Row>
    );
  }
  return (
    <Row>
      {/* The label is also inside the link (for screen readers), so its name says what it is. */}
      <span aria-hidden="true">{t(FOCUS_LABEL[focus.kind])}</span>
      <Link
        to={`/${focus.activity}`}
        className={`rounded-full px-3 py-1 text-sm font-extrabold text-ink underline-offset-2 hover:underline ${skillTheme(focus.activity).bg}`}
      >
        <span className="sr-only">{`${t(FOCUS_LABEL[focus.kind])}:`}</span>{' '}
        {t(`nav.${focus.activity}`)}
      </Link>
    </Row>
  );
}

function MockRow({ lastMock }: { lastMock: LastMock }) {
  const { t } = useTranslation();
  let value: ReactNode;
  if (lastMock === null) {
    value = (
      <Link to="/mock" className={LINK_CLASS}>
        {t('home.today.startMock')}
      </Link>
    );
  } else if (lastMock.status === 'in-progress') {
    value = (
      <span className="flex items-center gap-3">
        <span>{t('home.today.mockInProgress')}</span>
        <Link to={mockPath(lastMock.id)} className={LINK_CLASS}>
          {t('home.today.continueMock')}
        </Link>
      </span>
    );
  } else {
    const label =
      lastMock.passed === 'pending'
        ? t('home.today.mockPending')
        : t(`mock.result.outcome.${lastMock.passed ? 'apto' : 'no-apto'}`);
    value = (
      <Link to={mockPath(lastMock.id)} className={LINK_CLASS}>
        {label}
      </Link>
    );
  }
  return (
    <Row>
      <span>{t('home.today.lastMock')}</span>
      {value}
    </Row>
  );
}

/**
 * «For today»: cards to review, the skill to work on and the last mock exam. Without `data` (still
 * loading) the same card shows a loading line, so it is not replaced when the data arrive.
 */
export function TodayCard({ data }: { data?: TodayCardProps }) {
  const { t } = useTranslation();
  return (
    <Card as="section" elevated aria-labelledby="home-today" className="pt-3 pb-1">
      <h2 id="home-today" className="mb-1 text-lg font-extrabold">
        {t('home.today.title')}
      </h2>
      {data ? (
        <ul>
          <DueRow
            dueCount={data.dueCount}
            {...(data.dueRetry ? { dueRetry: data.dueRetry } : {})}
          />
          <FocusRow focus={data.focus} />
          <MockRow lastMock={data.lastMock} />
        </ul>
      ) : (
        <p role="status" className="pb-2">
          {t('common.loading')}
        </p>
      )}
    </Card>
  );
}
