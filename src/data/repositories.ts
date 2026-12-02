import type { AttemptRepository } from './attempts';
import type { RecordingRepository } from './recordings';
import type { SettingsRepository } from './settings';

export interface Repositories {
  settings: SettingsRepository;
  attempts: AttemptRepository;
  recordings: RecordingRepository;
}
