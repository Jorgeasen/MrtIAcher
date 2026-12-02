import { runAttemptRepositoryContract } from '../attemptRepository.contract';
import { runRecordingRepositoryContract } from '../recordingRepository.contract';
import { runSettingsRepositoryContract } from '../settingsRepository.contract';
import { createMemoryRepositories } from './createMemoryRepositories';

runSettingsRepositoryContract('memory', () => Promise.resolve(createMemoryRepositories().settings));
runAttemptRepositoryContract('memory', () => Promise.resolve(createMemoryRepositories().attempts));
runRecordingRepositoryContract('memory', () =>
  Promise.resolve(createMemoryRepositories().recordings),
);
