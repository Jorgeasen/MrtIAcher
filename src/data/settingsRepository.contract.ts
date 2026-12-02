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
        vocab: { newPerDay: 10, activeTopics: {} },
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
      expect(result).toEqual({
        uiLanguage: 'es',
        targetLevel: 'B2',
        transcription: false,
        vocab: { newPerDay: 10, activeTopics: {} },
      });
      expect(await repo.get()).toEqual(result);
    });

    it('persists vocabulary settings and returns copies', async () => {
      const repo = await makeRepo();
      const vocab = { newPerDay: 15, activeTopics: { B1: ['travel', 'food'] } };
      expect((await repo.update({ vocab })).vocab).toEqual(vocab);
      await repo.update({ targetLevel: 'B2' });
      const read = await repo.get();
      expect(read.vocab).toEqual(vocab);
      read.vocab.activeTopics.B1?.push('work');
      read.vocab.newPerDay = 3;
      expect((await repo.get()).vocab).toEqual(vocab);
    });

    it('merges a partial vocab patch into the stored vocab settings', async () => {
      const repo = await makeRepo();
      await repo.update({ vocab: { newPerDay: 20, activeTopics: { B2: ['work'] } } });
      expect((await repo.update({ vocab: { newPerDay: 5 } })).vocab).toEqual({
        newPerDay: 5,
        activeTopics: { B2: ['work'] },
      });
      await repo.update({ vocab: { activeTopics: { B1: ['travel'] } } });
      expect((await repo.get()).vocab).toEqual({
        newPerDay: 5,
        activeTopics: { B1: ['travel'] },
      });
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
      vocab: { newPerDay: 10, activeTopics: {} },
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

describe('sanitizeSettings: vocab', () => {
  it('keeps DEFAULT_SETTINGS immutable', () => {
    expect(Object.isFrozen(DEFAULT_SETTINGS)).toBe(true);
    expect(Object.isFrozen(DEFAULT_SETTINGS.vocab)).toBe(true);
    expect(Object.isFrozen(DEFAULT_SETTINGS.vocab.activeTopics)).toBe(true);
  });

  it('defaults to 10 new cards a day and no active topics', () => {
    expect(DEFAULT_SETTINGS.vocab).toEqual({ newPerDay: 10, activeTopics: {} });
    expect(sanitizeSettings({}).vocab).toEqual({ newPerDay: 10, activeTopics: {} });
    expect(sanitizeSettings({ vocab: 'x' }).vocab).toEqual({ newPerDay: 10, activeTopics: {} });
  });

  it('keeps an integer newPerDay from 1 to 50 and replaces anything else by 10', () => {
    for (const ok of [1, 25, 50]) {
      expect(sanitizeSettings({ vocab: { newPerDay: ok } }).vocab.newPerDay).toBe(ok);
    }
    for (const bad of [0, 51, 999, -3, 2.5, Number.NaN, '12', null]) {
      expect(sanitizeSettings({ vocab: { newPerDay: bad } }).vocab.newPerDay).toBe(10);
    }
  });

  it('keeps string topics per known level and drops everything else', () => {
    expect(
      sanitizeSettings({
        vocab: {
          newPerDay: 12,
          activeTopics: { B1: ['travel', 3, null, 'food'], B2: 'work', C1: ['x'] },
        },
      }).vocab,
    ).toEqual({ newPerDay: 12, activeTopics: { B1: ['travel', 'food'] } });
    expect(sanitizeSettings({ vocab: { activeTopics: ['travel'] } }).vocab.activeTopics).toEqual(
      {},
    );
    expect(sanitizeSettings({ vocab: { activeTopics: { B2: [] } } }).vocab.activeTopics).toEqual({
      B2: [],
    });
  });
});
