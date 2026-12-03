import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import type { Attempt } from '../../data/attempts';
import { isOpenMock, type MockExam } from '../../data/mockExams';
import { buttonClass } from '../../ui/buttonClass';
import { Card } from '../../ui/Card';
import { LINK_CLASS } from '../../ui/linkClass';
import { SkillFrame } from '../../ui/SkillFrame';
import { DiscardButton } from '../writing/WritingChrome';
import { AbandonButton } from './AbandonButton';
import { mockStepPath, stepState } from './mockHelpers';
import { MockResult } from './MockResult';
import { useMockExam } from './useMockExam';

const primary = buttonClass('primary');
const secondary = buttonClass('secondary');

type StepLabel = 'done' | 'absent' | 'inProgress' | 'interrupted' | 'next' | 'pending';

function stepLabel(mock: MockExam, index: number, stepAttempt: Attempt | undefined): StepLabel {
  const step = mock.steps[index];
  const finished = index < mock.current || (mock.status === 'completed' && index === mock.current);
  if (finished) return step?.absent ? 'absent' : 'done';
  if (index > mock.current || !isOpenMock(mock)) return 'pending';
  const state = stepState(stepAttempt);
  if (state === 'in-progress') return 'inProgress';
  if (state === 'interrupted') return 'interrupted';
  return 'next';
}

/** `/mock/:mockId`: the screen between activities (what is done, what comes next). */
export function MockStepScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { mockId } = useParams();
  const { view, failed, countAbsent, startOral, abandon } = useMockExam(mockId);

  if (view.phase === 'loading') {
    return (
      <SkillFrame title={t('mock.title')} skill="mock">
        <p>{t('practice.loading')}</p>
      </SkillFrame>
    );
  }
  if (view.phase !== 'ready') {
    return (
      <SkillFrame title={t('mock.title')} skill="mock">
        <p>{t(view.phase === 'notFound' ? 'mock.notFound' : 'practice.loadError')}</p>
        <Link to="/mock" className={LINK_CLASS}>
          {t('practice.back')}
        </Link>
      </SkillFrame>
    );
  }

  const { mock, stepAttempt } = view;
  const current = mock.steps[mock.current];
  const activity = current ? t(`nav.${current.activity}`) : '';
  const state = stepState(stepAttempt);
  const canContinue =
    (mock.status === 'written' || mock.status === 'oral') && state !== 'interrupted';

  return (
    <SkillFrame title={t('mock.title')} skill="mock">
      <Card>
        <ol aria-label={t('mock.stepsLabel')} className="divide-y divide-line">
          {mock.steps.map((step, i) => {
            const label = stepLabel(mock, i, stepAttempt);
            return (
              <li
                key={step.activity}
                className="flex flex-wrap justify-between gap-2 py-2 first:pt-0 last:pb-0"
              >
                <span className="font-narrow font-bold">{`${i + 1}. ${t(`nav.${step.activity}`)}`}</span>
                <span
                  className={
                    label === 'done'
                      ? 'font-extrabold text-success'
                      : label === 'next' || label === 'inProgress'
                        ? 'font-extrabold text-cobalt'
                        : 'text-ink/75'
                  }
                >
                  {t(`mock.status.${label}`)}
                </span>
              </li>
            );
          })}
        </ol>
      </Card>

      {failed && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {t('mock.saveError')}
        </p>
      )}

      {canContinue && (
        <section className="space-y-3">
          <p>
            {state === 'in-progress'
              ? t('mock.stepInProgress', { activity })
              : t('mock.next', { activity })}
          </p>
          <div className="flex flex-wrap items-start gap-2">
            <Link to={mockStepPath(mock.id, mock.current)} className={primary}>
              {t('mock.continue')}
            </Link>
            {state === 'not-started' && (
              <DiscardButton
                className={secondary}
                onConfirm={() => void countAbsent()}
                confirmKey="mock.countAbsentConfirm"
                yesKey="mock.countAbsentYes"
                noKey="mock.countAbsentNo"
              >
                {t('mock.countAbsent')}
              </DiscardButton>
            )}
          </div>
        </section>
      )}

      {isOpenMock(mock) && mock.status !== 'oral-pending' && state === 'interrupted' && (
        <section className="space-y-3">
          <p>{t('mock.interrupted', { activity })}</p>
          <div className="flex flex-wrap gap-2">
            <Link to={mockStepPath(mock.id, mock.current)} className={primary}>
              {t('mock.repeat')}
            </Link>
            <button type="button" className={secondary} onClick={() => void countAbsent()}>
              {t('mock.countAbsent')}
            </button>
          </div>
        </section>
      )}

      {mock.status === 'oral-pending' && (
        <section className="space-y-3">
          <p>{t('mock.writtenDone')}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primary}
              onClick={() => {
                void startOral().then((ok) => {
                  if (ok) void navigate(mockStepPath(mock.id, mock.current));
                });
              }}
            >
              {t('mock.oralNow')}
            </button>
            <button type="button" className={secondary} onClick={() => void navigate('/mock')}>
              {t('mock.oralLater')}
            </button>
          </div>
        </section>
      )}

      {mock.status === 'completed' && <p>{t('mock.completed')}</p>}
      {(mock.status === 'completed' || mock.status === 'oral-pending') && (
        <MockResult mock={mock} />
      )}
      {mock.status === 'abandoned' && <p>{t('mock.abandoned')}</p>}

      {isOpenMock(mock) ? (
        <AbandonButton onConfirm={() => void abandon()} />
      ) : (
        <Link to="/mock" className={LINK_CLASS}>
          {t('mock.toHome')}
        </Link>
      )}
    </SkillFrame>
  );
}
