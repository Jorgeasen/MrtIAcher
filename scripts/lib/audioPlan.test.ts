import { describe, expect, it } from 'vitest';
import { scriptHash } from '../../src/content/scriptHash.ts';
import {
  applyGenerated,
  audioScriptHash,
  audioPathFor,
  buildTurnPlan,
  concatPcm,
  makeWav,
  LENGTH_SCALE,
  needsGeneration,
  parseVoice,
  parseWav,
  piperArgs,
  pcmDurationSeconds,
  silencePcm,
} from './audioPlan.ts';

const script = [
  { speaker: 'Ann', voice: 'en_GB-vctk-medium:p239', text: 'Hello.' },
  { speaker: 'Bob', voice: 'en_US-libritts_r-medium:3922', text: 'Hi there.' },
  { speaker: 'Ann', voice: 'en_GB-vctk-medium:p239', text: 'Bye.' },
];

describe('parseVoice', () => {
  it('splits model and speaker', () => {
    expect(parseVoice('en_GB-vctk-medium:p239')).toEqual({
      model: 'en_GB-vctk-medium',
      speaker: 'p239',
    });
    expect(parseVoice('en_GB-cori-medium')).toEqual({ model: 'en_GB-cori-medium' });
  });
  it('rejects malformed ids', () => {
    expect(() => parseVoice('')).toThrow();
    expect(() => parseVoice('a:b:c')).toThrow();
    expect(() => parseVoice('../evil')).toThrow();
  });
});

describe('buildTurnPlan', () => {
  it('puts silence between turns only, 0.6 s by default', () => {
    const plan = buildTurnPlan(script);
    expect(plan.map((s) => s.kind)).toEqual(['speech', 'silence', 'speech', 'silence', 'speech']);
    expect(plan[1]).toEqual({ kind: 'silence', seconds: 0.6 });
    expect(plan[2]).toMatchObject({ kind: 'speech', index: 1, text: 'Hi there.' });
  });
  it('honours a custom pause and a single turn', () => {
    expect(buildTurnPlan(script.slice(0, 1), 1)).toHaveLength(1);
    expect(buildTurnPlan(script, 1.2)[1]).toEqual({ kind: 'silence', seconds: 1.2 });
  });
});

describe('needsGeneration', () => {
  const hash = audioScriptHash(script);
  it('is false when audio exists and hash matches', () => {
    expect(needsGeneration({ script, scriptHash: hash }, true, false)).toBe(false);
  });
  it('is true when audio is missing, hash differs or force is set', () => {
    expect(needsGeneration({ script, scriptHash: hash }, false, false)).toBe(true);
    expect(needsGeneration({ script, scriptHash: 'x' }, true, false)).toBe(true);
    expect(needsGeneration({ script, scriptHash: hash }, true, true)).toBe(true);
  });
  it('is true when the stored hash was made without the current length scales', () => {
    expect(needsGeneration({ script, scriptHash: scriptHash(script) }, true, false)).toBe(true);
  });
});

describe('applyGenerated', () => {
  it('updates audio, durationSeconds and scriptHash without touching the rest', () => {
    const task = {
      id: 'b1-listening-matching-0002',
      level: 'B1',
      title: 'T',
      stimulus: {
        kind: 'audio' as const,
        script,
        audio: 'old.opus',
        durationSeconds: 1,
        scriptHash: 'x',
      },
    };
    const updated = applyGenerated(task, 12.34);
    expect(updated.stimulus).toEqual({
      kind: 'audio',
      script,
      audio: 'content-audio/b1/b1-listening-matching-0002.opus',
      durationSeconds: 12.4,
      scriptHash: audioScriptHash(script),
    });
    expect(updated.title).toBe('T');
    expect(task.stimulus.audio).toBe('old.opus');
  });
  it('audioPathFor lowercases the level', () => {
    expect(audioPathFor('B2', 'x-1')).toBe('content-audio/b2/x-1.opus');
  });
});

describe('wav helpers', () => {
  it('round-trips PCM and computes duration', () => {
    const pcm = concatPcm([silencePcm(0.5, 22050), silencePcm(0.25, 22050)]);
    const wav = makeWav(pcm, 22050);
    const parsed = parseWav(wav);
    expect(parsed.sampleRate).toBe(22050);
    expect(parsed.pcm.length).toBe(pcm.length);
    expect(pcmDurationSeconds(parsed.pcm, parsed.sampleRate)).toBeCloseTo(0.75, 3);
  });
  it('rejects non-WAV input', () => {
    expect(() => parseWav(Buffer.from('nope'))).toThrow(/WAV/);
  });
});

describe('piperArgs', () => {
  it('passes the per-model length scale from LENGTH_SCALE', () => {
    expect(
      piperArgs({
        model: 'en_GB-vctk-medium',
        modelPath: 'm.onnx',
        speakerId: 3,
        outFile: 'o.wav',
      }),
    ).toEqual([
      '-m',
      'm.onnx',
      '-s',
      '3',
      '--length_scale',
      String(LENGTH_SCALE['en_GB-vctk-medium']),
      '-f',
      'o.wav',
      '-q',
    ]);
    expect(
      piperArgs({ model: 'en_US-libritts_r-medium', modelPath: 'u.onnx', outFile: 'o.wav' }),
    ).toEqual([
      '-m',
      'u.onnx',
      '--length_scale',
      String(LENGTH_SCALE['en_US-libritts_r-medium']),
      '-f',
      'o.wav',
      '-q',
    ]);
  });
  it('slows both installed models down compared with their Piper defaults', () => {
    expect(LENGTH_SCALE['en_GB-vctk-medium']).toBeGreaterThan(1.4);
    expect(LENGTH_SCALE['en_US-libritts_r-medium']).toBeGreaterThan(1);
  });
  it('keeps the model default for a model without an entry', () => {
    expect(piperArgs({ model: 'other', modelPath: 'x.onnx', outFile: 'o.wav' })).toEqual([
      '-m',
      'x.onnx',
      '-f',
      'o.wav',
      '-q',
    ]);
  });
});

describe('audioScriptHash', () => {
  it('hashes the script together with the length scale of each turn model', () => {
    expect(audioScriptHash(script)).toBe(
      scriptHash(script, (voice) => LENGTH_SCALE[parseVoice(voice).model]),
    );
    expect(audioScriptHash(script)).not.toBe(scriptHash(script));
  });
});
