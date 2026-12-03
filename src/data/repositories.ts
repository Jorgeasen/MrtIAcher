import type { AttemptRepository } from './attempts';
import type { BackupRepository } from './backup/format';
import type { MockExamRepository } from './mockExams';
import type { RecordingRepository } from './recordings';
import type { SettingsRepository } from './settings';
import type { VocabRepository } from './vocab';

export interface Repositories {
  settings: SettingsRepository;
  attempts: AttemptRepository;
  recordings: RecordingRepository;
  vocab: VocabRepository;
  mockExams: MockExamRepository;
  backup: BackupRepository;
}
