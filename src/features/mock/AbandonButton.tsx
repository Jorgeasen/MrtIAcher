import { useTranslation } from 'react-i18next';
import { DiscardButton } from '../writing/WritingChrome';

/** "Abandon the mock exam", with a confirmation. */
export function AbandonButton({ onConfirm }: { onConfirm: () => void }) {
  const { t } = useTranslation();
  return (
    <DiscardButton
      onConfirm={onConfirm}
      confirmKey="mock.abandonConfirm"
      yesKey="mock.abandonYes"
      noKey="mock.abandonNo"
    >
      {t('mock.abandon')}
    </DiscardButton>
  );
}
