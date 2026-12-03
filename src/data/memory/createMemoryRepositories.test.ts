import { runBackupRepositoryContract } from '../backupRepository.contract';
import { runAttemptRepositoryContract } from '../attemptRepository.contract';
import { runMockExamRepositoryContract } from '../mockExamRepository.contract';
import { runRecordingRepositoryContract } from '../recordingRepository.contract';
import { runSettingsRepositoryContract } from '../settingsRepository.contract';
import { runVocabRepositoryContract } from '../vocabRepository.contract';
import { createMemoryRepositories } from './createMemoryRepositories';

runSettingsRepositoryContract('memory', () => Promise.resolve(createMemoryRepositories().settings));
runAttemptRepositoryContract('memory', () => Promise.resolve(createMemoryRepositories().attempts));
runRecordingRepositoryContract('memory', () =>
  Promise.resolve(createMemoryRepositories().recordings),
);
runVocabRepositoryContract('memory', () => Promise.resolve(createMemoryRepositories().vocab));
runMockExamRepositoryContract('memory', () =>
  Promise.resolve(createMemoryRepositories().mockExams),
);
runBackupRepositoryContract('memory', () => Promise.resolve(createMemoryRepositories()));
