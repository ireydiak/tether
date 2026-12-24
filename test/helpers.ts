import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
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

const FLOCI_LABEL = ['--filter', 'label=floci=true'];

function lines(...args: string[]): string[] {
  return docker(...args).split('\n').filter(Boolean);
}

/** Volumes and networks Floci made before these tests, which are not ours to remove. */
let earlier = { volumes: new Set<string>(), networks: new Set<string>() };

/** The tests own the `tether` container while they run, so they must not take over a developer's. */
export function requireNoTether(): void {
  if (containerExists()) {
    throw new Error('A "tether" container already exists. Remove it before running the tests.');
  }
  earlier = {
    volumes: new Set(lines('volume', 'ls', '-q', ...FLOCI_LABEL)),
    networks: new Set(lines('network', 'ls', '-q', ...FLOCI_LABEL)),
  };
}

/** Removes Floci and every container, volume and network that running it created. */
export function removeTether(): void {
  const ids = new Set([
    ...lines('ps', '-aq', '--filter', 'network=tether'),
    ...lines('ps', '-aq', '--filter', 'name=^tether$'),
  ]);
  if (ids.size) docker('rm', '-f', '-v', ...ids);
  if (lines('network', 'ls', '-q', '--filter', 'name=^tether$').length) docker('network', 'rm', 'tether');
  for (const network of lines('network', 'ls', '-q', ...FLOCI_LABEL)) {
    if (!earlier.networks.has(network)) docker('network', 'rm', network);
  }
  for (const volume of lines('volume', 'ls', '-q', ...FLOCI_LABEL)) {
    if (!earlier.volumes.has(volume)) docker('volume', 'rm', volume);
  }
}

/** Evaluates shell commands, starting from `base`, and returns the variables that result. */
export function shellAfterEval(script: string, base: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const output = execFileSync('sh', ['-c', `${script}\nenv`], { env: base, encoding: 'utf8' });
  return Object.fromEntries(
    output.split('\n').filter(Boolean).map((line) => {
      const at = line.indexOf('=');
      return [line.slice(0, at), line.slice(at + 1)];
    }),
  );
}

/** The environment a developer's shell has after `eval "$(tether env)"`. */
export function tetherShell(): Record<string, string> {
  const { status, stdout, stderr } = tether(['env']);
  if (status !== 0) throw new Error(stderr);
  return shellAfterEval(stdout);
}

export function fixture(name: string): string {
  return fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
}

export function installFixture(name: string): void {
  if (existsSync(`${fixture(name)}/node_modules`)) return;
  execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: fixture(name), stdio: 'inherit' });
}
