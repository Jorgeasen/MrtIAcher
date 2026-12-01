// Installs the local audio toolchain into tools/ (gitignored): Piper (Windows), the chosen voices
// and a static ffmpeg. Every download is verified against a SHA-256 pinned here.
// Voices and licences: docs/content/voices.md.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchVerified } from './lib/download.ts';
import type { Download } from './lib/download.ts';
import { findFfmpeg, piperDir, piperExe, toolsDir, voicesDir } from './lib/tools.ts';

const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve';
const dl = join(toolsDir, 'dl');

const PIPER: Download = {
  url: 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip',
  sha256: 'f3c58906402b24f3a96d92145f58acba6d86c9b5db896d207f78dc80811efcea',
  dest: join(dl, 'piper_windows_amd64.zip'),
};

// en_GB-vctk-medium is pinned at tag v1.0.0: the newer revision uses the Piper 1.5 phoneme format,
// which the last Windows binary (2023.11.14-2, Piper 1.2) cannot read.
const VOICES: Download[] = [
  {
    url: `${HF}/v1.0.0/en/en_GB/vctk/medium/en_GB-vctk-medium.onnx`,
    sha256: '4e9fc85ab9009385319fc6bae7f55577f8a2d7ee77fd9159a5500eb6531f41e6',
    dest: join(voicesDir, 'en_GB-vctk-medium.onnx'),
  },
  {
    url: `${HF}/v1.0.0/en/en_GB/vctk/medium/en_GB-vctk-medium.onnx.json`,
    sha256: '7f85e6391ed0f7f46e4abd19345929a16be931a0c9945086f96692dce2087fa8',
    dest: join(voicesDir, 'en_GB-vctk-medium.onnx.json'),
  },
  {
    url: `${HF}/main/en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx`,
    sha256: '10bb85e071d616fcf4071f369f1799d0491492ab3c5d552ec19fb548fac13195',
    dest: join(voicesDir, 'en_US-libritts_r-medium.onnx'),
  },
  {
    url: `${HF}/main/en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx.json`,
    sha256: 'b471dc60d2d8335e819c393d196d6fbf792817f40051257b269878505bc9afb3',
    dest: join(voicesDir, 'en_US-libritts_r-medium.onnx.json'),
  },
];

const FFMPEG: Download = {
  url: 'https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.1-essentials_build.zip',
  sha256: 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd',
  dest: join(dl, 'ffmpeg-9.1-essentials_build.zip'),
};

// Windows ships bsdtar (understands .zip); Git Bash's GNU tar does not, so use the system one.
// A marker file is written only after a successful extraction, so an interrupted install is retried.
const marker = (into: string) => join(into, '.extracted');
const isExtracted = (into: string) => existsSync(marker(into));

function unzip(zip: string, into: string, created: string) {
  rmSync(created, { recursive: true, force: true });
  mkdirSync(into, { recursive: true });
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  const result = spawnSync(existsSync(tar) ? tar : 'tar', ['-xf', zip, '-C', into], {
    stdio: 'inherit',
  });
  if (result.status !== 0) throw new Error(`could not extract ${zip}`);
  writeFileSync(
    marker(created),
    `${zip}
`,
  );
}

if (process.platform !== 'win32') {
  console.error('setup:piper installs the Windows builds of Piper and ffmpeg (Windows only).');
  process.exit(1);
}

await fetchVerified(PIPER);
// The Piper zip contains a top-level `piper/` folder (tools/piper/piper/piper.exe).
const piperFolder = join(piperDir, 'piper');
if (!isExtracted(piperFolder) || !existsSync(piperExe)) unzip(PIPER.dest, piperDir, piperFolder);
for (const voice of VOICES) await fetchVerified(voice);
const ffmpegDir = join(toolsDir, 'ffmpeg');
if (!isExtracted(ffmpegDir) || !findFfmpeg()) {
  await fetchVerified(FFMPEG);
  unzip(FFMPEG.dest, ffmpegDir, ffmpegDir);
}

const ffmpeg = findFfmpeg();
if (!existsSync(piperExe) || !ffmpeg) {
  console.error('setup:piper failed: piper.exe or ffmpeg.exe is missing after installation.');
  process.exit(1);
}
console.log(`\nPiper:  ${piperExe}\nffmpeg: ${ffmpeg}\nReady. Next: pnpm generate:audio`);
