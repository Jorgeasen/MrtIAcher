import { describe, expect, it, vi } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { speakingFixture, speakingFixtureFiles } from '../../test/fixtures/speaking';
import { oralRubricFixture } from '../../test/fixtures/speaking/rubric';
import {
  completeSpeaking,
  composeSpeakingSection,
  newSpeakingSectionAttempt,
  newSpeakingTaskAttempt,
  oralSlots,
  resolveSpeakingTasks,
  speakingSectionPrepMinutes,
  speakingVoicePass,
  recordingFileName,
  protectedRecordingIds,
  speakingAttemptPath,
  speakingPassText,
  speakingTaskSpec,
  speakingMinutesRange,
} from './speakingHelpers';
import { lookupOf } from '../../test/taskLookup';

const catalog = createContentCatalog(speakingFixtureFiles);
const fixtureTasks = lookupOf(speakingFixtureFiles);
const MONOLOGUE = 'b1-speaking-oral-monologue-0001';
const DIALOGUE = 'b1-speaking-oral-dialogue-0001';
const MEDIATION = 'b1-mediation-oral-mediation-0001';

function task(id: string) {
  const found = fixtureTasks.getSpeaking(id);
  if (!found) throw new Error(id);
  return found;
}

function attempt(entries: Attempt['tasks']): Attempt {
  return {
    id: crypto.randomUUID(),
    mode: 'task',
    level: 'B1',
    activity: 'speaking',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: entries,
  };
}

describe('speakingHelpers', () => {
  it('points to the attempt screen', () => {
    expect(speakingAttemptPath('abc')).toBe('/speaking/attempt/abc');
  });

  it('names the downloaded recording with an extension from its type', () => {
    expect(recordingFileName('t1', 'audio/webm;codecs=opus')).toBe('t1-recording.webm');
    expect(recordingFileName('t1', 'audio/mp4')).toBe('t1-recording.mp4');
    expect(recordingFileName('t1', 'audio/ogg;codecs=opus')).toBe('t1-recording.ogg');
    expect(recordingFileName('t1', '')).toBe('t1-recording.webm');
  });

  it('finds the slot of every oral task type', () => {
    expect(speakingTaskSpec('B1', task(MONOLOGUE))?.prepMinutes).toBe(8);
    expect(speakingTaskSpec('B1', task(DIALOGUE))?.prepMinutes).toBe(7);
    expect(speakingTaskSpec('B1', task(MEDIATION))?.speakingMinutesMax).toBe(2.5);
  });

  it('creates an in-progress speaking attempt for one task', () => {
    const a = newSpeakingTaskAttempt(task(MEDIATION), 5);
    expect(a).toMatchObject({ mode: 'task', activity: 'speaking', status: 'in-progress' });
    expect(a.tasks).toEqual([{ taskId: MEDIATION, answers: {}, plays: 0 }]);
  });

  it('completes with pending grading and leaves empty fields out', () => {
    const done = completeSpeaking(newSpeakingTaskAttempt(task(MONOLOGUE), 1), 9, {
      recordingId: 'r1',
      transcript: '  ',
      notes: 'my notes',
    });
    expect(done.status).toBe('completed');
    expect(done.finishedAt).toBe(9);
    expect(done.tasks[0]).toEqual({
      taskId: MONOLOGUE,
      answers: {},
      plays: 0,
      recordingId: 'r1',
      notes: 'my notes',
      grading: { status: 'pending', marks: {} },
    });
  });

  it('protects recordings whose phonological control is still to be self-assessed', () => {
    const ids = protectedRecordingIds(
      [
        attempt([{ taskId: MONOLOGUE, answers: {}, plays: 0, recordingId: 'pending' }]),
        attempt([
          {
            taskId: DIALOGUE,
            answers: {},
            plays: 0,
            recordingId: 'assessed',
            grading: { status: 'graded', marks: { 'phonological-control': 8 } },
          },
        ]),
        attempt([{ taskId: MEDIATION, answers: {}, plays: 0, recordingId: 'mediation' }]),
        attempt([{ taskId: DIALOGUE, answers: {}, plays: 0 }]),
      ],
      catalog,
    );
    expect(ids).toEqual(['pending']);
  });

  it('builds the voice pass and the transcript package, or nothing without oral descriptors', () => {
    const t = task(MONOLOGUE);
    const taskSpec = speakingTaskSpec('B1', t);
    if (!taskSpec) throw new Error('slot');
    const voice = speakingPassText({
      level: 'B1',
      task: t,
      taskSpec,
      rubric: oralRubricFixture,
      mode: 'voice',
    });
    expect(voice).toContain('voice mode');
    const transcript = speakingPassText({
      level: 'B1',
      task: t,
      taskSpec,
      rubric: oralRubricFixture,
      mode: 'transcript',
      transcript: 'I go to the beach.',
    });
    expect(transcript).toContain('I go to the beach.');
    expect(
      speakingPassText({
        level: 'B1',
        task: t,
        taskSpec,
        rubric: { level: 'B1', written: {} },
        mode: 'voice',
      }),
    ).toBeUndefined();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      speakingPassText({
        level: 'B1',
        task: t,
        taskSpec,
        rubric: { level: 'B1', written: {}, oral: { 'oral-monologue': {} } },
        mode: 'voice',
      }),
    ).toBeUndefined();
    vi.restoreAllMocks();
  });
});

describe('speaking section helpers', () => {
  it('composes one task per oral slot (monologue, dialogue, oral mediation), fresh ones first', () => {
    const picked = composeSpeakingSection('B1', catalog, [], () => 0);
    expect(picked?.map((r) => r.id)).toEqual([MONOLOGUE, DIALOGUE, MEDIATION]);
    expect(oralSlots('B1').map((s) => s.id)).toEqual([
      'speaking-1',
      'speaking-2',
      'mediation-oral',
    ]);
    const second = { ...speakingFixture(MONOLOGUE), id: 'b1-speaking-oral-monologue-0002' };
    const more = createContentCatalog({
      ...speakingFixtureFiles,
      '/content/b1/speaking/b1-speaking-oral-monologue-0002.json': second,
    });
    expect(composeSpeakingSection('B1', more, [MONOLOGUE], () => 0)?.[0]?.id).toBe(
      'b1-speaking-oral-monologue-0002',
    );
    const empty = createContentCatalog({});
    expect(composeSpeakingSection('B1', empty, [], () => 0)).toBeNull();
  });

  it('creates a section attempt without a deadline', () => {
    const a = newSpeakingSectionAttempt('B1', [MONOLOGUE, DIALOGUE, MEDIATION], 7);
    expect(a).toMatchObject({ mode: 'section', activity: 'speaking', status: 'in-progress' });
    expect(a.deadlineAt).toBeUndefined();
    expect(a.tasks.map((t) => t.taskId)).toEqual([MONOLOGUE, DIALOGUE, MEDIATION]);
    expect(speakingSectionPrepMinutes('B1')).toBe(20);
  });

  it('resolves the tasks of an attempt, or null when one no longer exists', () => {
    const a = newSpeakingSectionAttempt('B1', [MONOLOGUE, DIALOGUE, MEDIATION], 7);
    expect(resolveSpeakingTasks(a, fixtureTasks)?.map((r) => r.spec.id)).toEqual([
      'speaking-1',
      'speaking-2',
      'mediation-oral',
    ]);
    expect(
      resolveSpeakingTasks(
        { ...a, tasks: [{ taskId: 'gone', answers: {}, plays: 0 }] },
        fixtureTasks,
      ),
    ).toBeNull();
  });

  it('builds one voice pass for several tasks, or nothing without their oral descriptors', () => {
    const a = newSpeakingSectionAttempt('B1', [MONOLOGUE, DIALOGUE, MEDIATION], 7);
    const resolved = resolveSpeakingTasks(a, fixtureTasks) ?? [];
    const pass = speakingVoicePass('B1', resolved, oralRubricFixture);
    expect(pass).toContain(MONOLOGUE);
    expect(pass).toContain(DIALOGUE);
    expect(pass).toContain(MEDIATION);
    expect(
      speakingVoicePass('B1', resolved, {
        level: 'B1',
        written: {},
        oral: { 'oral-monologue': oralRubricFixture.oral?.['oral-monologue'] },
      }),
    ).toBeUndefined();
    expect(speakingVoicePass('B1', resolved, undefined)).toBeUndefined();
  });
});

describe('speakingMinutesRange', () => {
  it('formats the speaking time of a slot for the UI language', () => {
    const monologue = speakingTaskSpec('B1', task(MONOLOGUE));
    const dialogue = speakingTaskSpec('B1', task(DIALOGUE));
    const mediation = speakingTaskSpec('B1', task(MEDIATION));
    expect(monologue && speakingMinutesRange(monologue, 'en')).toBe('5–5.5');
    expect(monologue && speakingMinutesRange(monologue, 'es')).toBe('5–5,5');
    expect(dialogue && speakingMinutesRange(dialogue, 'en')).toBe('5');
    expect(mediation && speakingMinutesRange(mediation, 'es')).toBe('2–2,5');
  });

  it('returns null when the slot has no speaking time', () => {
    expect(speakingMinutesRange({ id: 'x' } as never, 'en')).toBeNull();
  });
});
