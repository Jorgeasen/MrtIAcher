import { runSettingsRepositoryContract } from '../settingsRepository.contract';
import { createMemoryRepositories } from './createMemoryRepositories';

runSettingsRepositoryContract('memory', () => Promise.resolve(createMemoryRepositories().settings));
