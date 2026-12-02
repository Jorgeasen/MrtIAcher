import Dexie, { type EntityTable } from 'dexie';
import type { Attempt } from '../attempts';
import type { ReviewLog, VocabCard } from '../../domain/vocab/types';
import type { MockExam } from '../mockExams';
import type { Recording } from '../recordings';
import type { Settings } from '../settings';
import type { OwnWord } from '../vocab';

export const SETTINGS_ID = 'singleton';

export type SettingsRow = Settings & { id: string };

export class MrtIAcherDB extends Dexie {
  settings!: EntityTable<SettingsRow, 'id'>;
  attempts!: EntityTable<Attempt, 'id'>;
  recordings!: EntityTable<Recording, 'id'>;
  vocabCards!: EntityTable<VocabCard, 'id'>;
  ownWords!: EntityTable<OwnWord, 'id'>;
  reviewLogs!: EntityTable<ReviewLog, 'id'>;
  mockExams!: EntityTable<MockExam, 'id'>;

  constructor(name = 'mrtiacher') {
    super(name);
    this.version(1).stores({ settings: 'id' });
    // v2 only adds the attempts table; existing settings rows need no data migration.
    this.version(2).stores({
      settings: 'id',
      attempts: '&id, activity, status, startedAt, [activity+status]',
    });
    // v3 only adds the recordings table (speaking audio as ArrayBuffer); no data migration.
    this.version(3).stores({
      settings: 'id',
      attempts: '&id, activity, status, startedAt, [activity+status]',
      recordings: '&id, attemptId, createdAt',
    });
    // v4 only adds the vocabulary tables (FSRS cards, own words, review logs); no data migration.
    // Settings rows without `vocab` get its defaults from sanitizeSettings on read.
    this.version(4).stores({
      settings: 'id',
      attempts: '&id, activity, status, startedAt, [activity+status]',
      recordings: '&id, attemptId, createdAt',
      vocabCards: '&id, wordId, fsrs.due',
      ownWords: '&id',
      reviewLogs: '&id, cardId, wordId, reviewedAt',
    });
    // v5 adds the mockExams table and the mockExamId index on attempts; no data migration
    // (existing attempts have no mockExamId and stay out of the index).
    this.version(5).stores({
      settings: 'id',
      attempts: '&id, activity, status, startedAt, [activity+status], mockExamId',
      recordings: '&id, attemptId, createdAt',
      vocabCards: '&id, wordId, fsrs.due',
      ownWords: '&id',
      reviewLogs: '&id, cardId, wordId, reviewedAt',
      mockExams: '&id, status, startedAt',
    });
  }
}
