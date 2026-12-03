import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRepositories } from '../../data/RepositoryProvider';
import { DiscardButton } from '../writing/WritingChrome';

/** "Delete recording" with a second tap to confirm; `onDeleted` runs once the audio is gone. */
export function DeleteRecordingButton({
  recordingId,
  onDeleted,
}: {
  recordingId: string;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const { recordings } = useRepositories();
  const [failed, setFailed] = useState(false);

  function remove() {
    setFailed(false);
    recordings.delete(recordingId).then(onDeleted, (error: unknown) => {
      console.error('Could not delete the recording', error);
      setFailed(true);
    });
  }

  return (
    <div className="space-y-2">
      <DiscardButton
        onConfirm={remove}
        confirmKey="speaking.deleteRecordingConfirm"
        yesKey="speaking.deleteRecordingYes"
        noKey="speaking.deleteRecordingNo"
      >
        {t('speaking.deleteRecording')}
      </DiscardButton>
      {failed && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {t('speaking.deleteRecordingError')}
        </p>
      )}
    </div>
  );
}
