import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const root = join(import.meta.dirname, '..', '..');
export const toolsDir = join(root, 'tools');
export const piperDir = join(toolsDir, 'piper');
export const voicesDir = join(piperDir, 'voices');
export const piperExe = join(piperDir, 'piper', 'piper.exe');

/** ffmpeg installed by `pnpm setup:piper` (tools/ffmpeg/<build>/bin), else the one in PATH. */
export function findFfmpeg(): string | undefined {
  const local = join(toolsDir, 'ffmpeg');
  if (existsSync(local)) {
    for (const entry of readdirSync(local)) {
      const exe = join(local, entry, 'bin', 'ffmpeg.exe');
      if (existsSync(exe)) return exe;
    }
  }
  return spawnSync('ffmpeg', ['-version']).status === 0 ? 'ffmpeg' : undefined;
}
