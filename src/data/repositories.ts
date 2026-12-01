import type { AttemptRepository } from './attempts';
import type { SettingsRepository } from './settings';

export interface Repositories {
  settings: SettingsRepository;
  attempts: AttemptRepository;
}
