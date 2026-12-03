import { scriptHash } from '../../src/content/scriptHash.ts';
import type { HashableTurn } from '../../src/content/scriptHash.ts';
import type { Level } from '../../src/domain/types.ts';

export const DEFAULT_SILENCE_SECONDS = 0.6;

export interface VoiceRef {
  model: string;
  speaker?: string;
}

/** Voice ids in task scripts are `<piper model>` or `<piper model>:<speaker>` (multi-speaker). */
export function parseVoice(voice: string): VoiceRef {
  const match = /^([A-Za-z0-9_-]+)(?::([A-Za-z0-9_-]+))?$/.exec(voice);
  if (!match) throw new Error(`invalid voice id '${voice}' (expected model or model:speaker)`);
  return match[2] ? { model: match[1], speaker: match[2] } : { model: match[1] };
}

/**
 * Speech rate per level and Piper model, passed as `--length_scale` (higher = slower). The
 * models' own defaults (VCTK 1.4, LibriTTS-R 1.0) give about 175-210 words per minute, too fast
 * for B1; the B1 values aim at roughly 140-165 wpm and the B2 ones at 160-180 wpm (calibrated
 * on the B2 listening tasks). A model without an entry keeps its own default.
 * The value is part of the task's scriptHash (see audioScriptHash), so changing it here makes
 * `pnpm generate:audio` regenerate every task of that level that uses the model, without --force.
 */
export const LENGTH_SCALE: Readonly<Record<Level, Readonly<Record<string, number>>>> = {
  B1: { 'en_GB-vctk-medium': 1.9, 'en_US-libritts_r-medium': 1.6 },
  B2: { 'en_GB-vctk-medium': 1.6, 'en_US-libritts_r-medium': 1.3 },
};

/** Command-line arguments for one Piper run (the text goes on stdin). */
export function piperArgs(options: {
  level: Level;
  model: string;
  modelPath: string;
  speakerId?: number;
  outFile: string;
}): string[] {
  const { level, model, modelPath, speakerId, outFile } = options;
  const lengthScale = LENGTH_SCALE[level][model];
  return [
    '-m',
    modelPath,
    ...(speakerId === undefined ? [] : ['-s', String(speakerId)]),
    ...(lengthScale === undefined ? [] : ['--length_scale', String(lengthScale)]),
    '-f',
    outFile,
    '-q',
  ];
}

/**
 * scriptHash of a listening script including each turn's model length scale. The pause between
 * turns (--silence) is not included: it is a command-line option, not stored in the task, so the
 * validator could not recompute the hash of audio generated with a non-default pause.
 */
export function audioScriptHash(level: Level, script: readonly HashableTurn[]): string {
  return scriptHash(script, (voice) => LENGTH_SCALE[level][voice.split(':')[0] ?? '']);
}

export type PlanStep =
  | { kind: 'speech'; index: number; voice: string; text: string }
  | { kind: 'silence'; seconds: number };

export function buildTurnPlan(
  script: readonly HashableTurn[],
  silenceSeconds = DEFAULT_SILENCE_SECONDS,
): PlanStep[] {
  const plan: PlanStep[] = [];
  script.forEach((turn, index) => {
    if (index > 0) plan.push({ kind: 'silence', seconds: silenceSeconds });
    plan.push({ kind: 'speech', index, voice: turn.voice, text: turn.text });
  });
  return plan;
}

export function needsGeneration(
  level: Level,
  stimulus: { script: readonly HashableTurn[]; scriptHash: string },
  audioExists: boolean,
  force: boolean,
): boolean {
  return force || !audioExists || audioScriptHash(level, stimulus.script) !== stimulus.scriptHash;
}

export const audioPathFor = (level: string, id: string) =>
  `content-audio/${level.toLowerCase()}/${id}.opus`;

interface AudioTaskLike {
  id: string;
  level: Level;
  stimulus: {
    kind: 'audio';
    script: HashableTurn[];
    audio: string;
    durationSeconds: number;
    scriptHash: string;
  };
}

/** Returns a copy of the task JSON with audio path, duration (rounded up to 0.1 s) and hash updated. */
export function applyGenerated<T extends AudioTaskLike>(task: T, durationSeconds: number): T {
  return {
    ...task,
    stimulus: {
      ...task.stimulus,
      audio: audioPathFor(task.level, task.id),
      durationSeconds: Math.ceil(durationSeconds * 10 - 1e-9) / 10,
      scriptHash: audioScriptHash(task.level, task.stimulus.script),
    },
  };
}

// ---- 16-bit mono PCM / WAV helpers (Piper writes WAV; we splice silence in between turns) ----

export function silencePcm(seconds: number, sampleRate: number): Buffer {
  return Buffer.alloc(Math.round(seconds * sampleRate) * 2);
}

export const concatPcm = (parts: Buffer[]): Buffer => Buffer.concat(parts);

export const pcmDurationSeconds = (pcm: Buffer, sampleRate: number): number =>
  pcm.length / 2 / sampleRate;

export function makeWav(pcm: Buffer, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export function parseWav(wav: Buffer): { sampleRate: number; pcm: Buffer } {
  if (
    wav.length < 44 ||
    wav.toString('ascii', 0, 4) !== 'RIFF' ||
    wav.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    throw new Error('not a WAV file');
  }
  let sampleRate = 0;
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const id = wav.toString('ascii', offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    if (id === 'fmt ') {
      if (wav.readUInt16LE(offset + 8 + 2) !== 1 || wav.readUInt16LE(offset + 8 + 14) !== 16) {
        throw new Error('unsupported WAV (need mono 16-bit PCM)');
      }
      sampleRate = wav.readUInt32LE(offset + 8 + 4);
    } else if (id === 'data') {
      const end = Math.min(offset + 8 + size, wav.length);
      return { sampleRate, pcm: wav.subarray(offset + 8, end) };
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error('WAV has no data chunk');
}
