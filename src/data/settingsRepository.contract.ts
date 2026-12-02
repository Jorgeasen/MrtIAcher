import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, sanitizeSettings, type SettingsRepository } from './settings';

export function runSettingsRepositoryContract(
  name: string,
  makeRepo: () => Promise<SettingsRepository>,
): void {
  describe(`SettingsRepository contract: ${name}`, () => {
    it('returns defaults on a fresh repository', async () => {
      const repo = await makeRepo();
      expect(await repo.get()).toEqual(DEFAULT_SETTINGS);
    });

    it('persists targetLevel and keeps uiLanguage null', async () => {
      const repo = await makeRepo();
      await repo.update({ targetLevel: 'B2' });
      expect(await repo.get()).toEqual({
        uiLanguage: null,
        targetLevel: 'B2',
        transcription: false,
      });
    });

    it('persists transcription', async () => {
      const repo = await makeRepo();
      expect((await repo.update({ transcription: true })).transcription).toBe(true);
      expect((await repo.get()).transcription).toBe(true);
    });

    it('persists the speaking capture choice', async () => {
      const repo = await makeRepo();
      expect((await repo.get()).speakingCapture).toBeUndefined();
      expect((await repo.update({ speakingCapture: 'transcribe' })).speakingCapture).toBe(
        'transcribe',
      );
      await repo.update({ targetLevel: 'B2' });
      expect((await repo.get()).speakingCapture).toBe('transcribe');
    });

    it('keeps the previous targetLevel when updating uiLanguage', async () => {
      const repo = await makeRepo();
      await repo.update({ targetLevel: 'B2' });
      const result = await repo.update({ uiLanguage: 'es' });
      expect(result).toEqual({ uiLanguage: 'es', targetLevel: 'B2', transcription: false });
      expect(await repo.get()).toEqual(result);
    });
  });
}

describe('sanitizeSettings', () => {
  it('falls back to defaults for invalid values', () => {
    expect(sanitizeSettings({ uiLanguage: 'de', targetLevel: 'C1' })).toEqual(DEFAULT_SETTINGS);
  });

  it('falls back to defaults for non-objects', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('x')).toEqual(DEFAULT_SETTINGS);
  });

  it('fills missing fields with defaults', () => {
    expect(sanitizeSettings({ uiLanguage: 'es' })).toEqual({
      uiLanguage: 'es',
      targetLevel: 'B1',
      transcription: false,
    });
  });

  it('defaults transcription to false and keeps a boolean', () => {
    expect(DEFAULT_SETTINGS.transcription).toBe(false);
    expect(sanitizeSettings({ transcription: 'yes' }).transcription).toBe(false);
    expect(sanitizeSettings({ transcription: true }).transcription).toBe(true);
  });

  it('keeps a valid speaking capture choice and drops anything else', () => {
    expect(DEFAULT_SETTINGS.speakingCapture).toBeUndefined();
    for (const choice of ['record', 'transcribe', 'both'] as const) {
      expect(sanitizeSettings({ speakingCapture: choice }).speakingCapture).toBe(choice);
    }
    expect(sanitizeSettings({ speakingCapture: 'all' })).not.toHaveProperty('speakingCapture');
    expect(sanitizeSettings({ speakingCapture: 1 })).not.toHaveProperty('speakingCapture');
  });
});
