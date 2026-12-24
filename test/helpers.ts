import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../dist/cli.js', import.meta.url));

export function tether(args: string[], options: { cwd?: string; env?: Record<string, string> } = {}) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

export function docker(...args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function containerExists(): boolean {
  return docker('ps', '-aq', '--filter', 'name=^tether$') !== '';
}

/** The tests own the `tether` container while they run, so they must not take over a developer's. */
export function requireNoTether(): void {
  if (containerExists()) {
    throw new Error('A "tether" container already exists. Remove it before running the tests.');
  }
}

/** Removes Floci, every container it launched, and the network they share. */
export function removeTether(): void {
  const ids = docker('ps', '-aq', '--filter', 'network=tether').split('\n').filter(Boolean);
  const all = new Set([...ids, ...docker('ps', '-aq', '--filter', 'name=^tether$').split('\n').filter(Boolean)]);
  if (all.size) docker('rm', '-f', '-v', ...all);
  if (docker('network', 'ls', '-q', '--filter', 'name=^tether$')) docker('network', 'rm', 'tether');
}
