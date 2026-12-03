// Generates the Opus audio of listening tasks with Piper + ffmpeg (installed by `pnpm setup:piper`).
//   pnpm generate:audio [--force] [--silence <seconds>] [contentDir] [publicDir]
// For every listening task whose audio is missing or whose scriptHash no longer matches the script:
// synthesises each turn with its voice, adds a pause between turns, encodes mono Opus ~24 kbps and
// updates audio, durationSeconds and scriptHash in the task JSON.
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { taskContentSchema } from '../src/content/taskContent.ts';
import { LEVELS } from '../src/domain/types.ts';
import type { Level } from '../src/domain/types.ts';
import {
  DEFAULT_SILENCE_SECONDS,
  applyGenerated,
  buildTurnPlan,
  concatPcm,
  makeWav,
  needsGeneration,
  parseVoice,
  parseWav,
  pcmDurationSeconds,
  piperArgs,
  silencePcm,
} from './lib/audioPlan.ts';
import { findFfmpeg, piperExe, root, voicesDir } from './lib/tools.ts';

const args = process.argv.slice(2);
const force = args.includes('--force');
const silenceIndex = args.indexOf('--silence');
const silenceSeconds = silenceIndex >= 0 ? Number(args[silenceIndex + 1]) : DEFAULT_SILENCE_SECONDS;
if (!Number.isFinite(silenceSeconds) || silenceSeconds < 0) {
  throw new Error('--silence needs a non-negative number of seconds');
}
const positional = args.filter(
  (a, i) => !a.startsWith('--') && (silenceIndex < 0 || i !== silenceIndex + 1),
);
const contentDir = resolve(positional[0] ?? join(root, 'content'));
const publicDir = resolve(positional[1] ?? join(root, 'public'));

const ffmpeg = findFfmpeg();
if (!existsSync(piperExe) || !ffmpeg) {
  console.error('Piper or ffmpeg not found. Run `pnpm setup:piper` first.');
  process.exit(1);
}

function speakerId(model: string, speaker: string | undefined): number | undefined {
  const config = JSON.parse(readFileSync(join(voicesDir, `${model}.onnx.json`), 'utf8')) as {
    num_speakers?: number;
    speaker_id_map?: Record<string, number>;
  };
  if (!config.num_speakers || config.num_speakers <= 1) return undefined;
  const id = speaker === undefined ? undefined : config.speaker_id_map?.[speaker];
  if (id === undefined) {
    throw new Error(`voice '${model}' is multi-speaker: use '${model}:<speaker>' (known speaker)`);
  }
  return id;
}

function synthesise(
  level: Level,
  voice: string,
  text: string,
  tmp: string,
): { sampleRate: number; pcm: Buffer } {
  const { model, speaker } = parseVoice(voice);
  const modelPath = join(voicesDir, `${model}.onnx`);
  if (!existsSync(modelPath)) throw new Error(`voice model not installed: ${model}`);
  const out = join(tmp, 'turn.wav');
  const result = spawnSync(
    piperExe,
    piperArgs({ level, model, modelPath, speakerId: speakerId(model, speaker), outFile: out }),
    { input: text, encoding: 'utf8' },
  );
  if (result.status !== 0) throw new Error(`piper failed for '${text}': ${result.stderr}`);
  return parseWav(readFileSync(out));
}

function encode(wav: Buffer, dest: string, tmp: string) {
  const input = join(tmp, 'all.wav');
  writeFileSync(input, wav);
  mkdirSync(dirname(dest), { recursive: true });
  const result = spawnSync(
    ffmpeg!,
    [
      '-y',
      '-loglevel',
      'error',
      '-i',
      input,
      '-ac',
      '1',
      '-c:a',
      'libopus',
      '-b:a',
      '24k',
      '-application',
      'voip',
      dest,
    ],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) throw new Error(`ffmpeg failed: ${result.stderr}`);
}

function formatJson(file: string) {
  const result = spawnSync(
    process.execPath,
    [join(root, 'node_modules', 'prettier', 'bin', 'prettier.cjs'), '--write', file],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(
      `prettier failed on ${file} (exit ${result.status}): ${result.stderr || result.error}`,
    );
  }
}

let generated = 0;
let checked = 0;
for (const level of LEVELS) {
  const dir = join(contentDir, level.toLowerCase(), 'listening');
  if (!existsSync(dir)) continue;
  for (const name of readdirSync(dir)
    .filter((n) => n.endsWith('.json'))
    .sort()) {
    const file = join(dir, name);
    const raw: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const parsed = taskContentSchema.parse(raw);
    const { stimulus } = parsed;
    if (stimulus?.kind !== 'audio') continue;
    checked += 1;
    const dest = join(publicDir, `content-audio/${level.toLowerCase()}/${parsed.id}.opus`);
    if (!needsGeneration(level, stimulus, existsSync(dest), force)) continue;

    const tmp = mkdtempSync(join(tmpdir(), 'mrtiacher-audio-'));
    try {
      let sampleRate = 0;
      const parts: Buffer[] = [];
      for (const step of buildTurnPlan(stimulus.script, silenceSeconds)) {
        if (step.kind === 'silence') {
          parts.push(silencePcm(step.seconds, sampleRate));
          continue;
        }
        const turn = synthesise(level, step.voice, step.text, tmp);
        if (sampleRate && turn.sampleRate !== sampleRate) {
          throw new Error(`${parsed.id}: voices with different sample rates cannot be mixed`);
        }
        sampleRate = turn.sampleRate;
        parts.push(turn.pcm);
      }
      const pcm = concatPcm(parts);
      encode(makeWav(pcm, sampleRate), dest, tmp);
      const updated = applyGenerated(
        raw as Parameters<typeof applyGenerated>[0],
        pcmDurationSeconds(pcm, sampleRate),
      );
      writeFileSync(file, `${JSON.stringify(updated, null, 2)}\n`);
      formatJson(file);
      generated += 1;
      console.log(
        `generated ${level.toLowerCase()}/listening/${name} (${updated.stimulus.durationSeconds}s)`,
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
}
console.log(`generate:audio done: ${generated} generated, ${checked - generated} up to date`);
