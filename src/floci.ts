import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { ENDPOINT, HOSTNAME, LOOPBACK, PORT } from './emulator.ts';

const IMAGE = 'floci/floci@sha256:a1e100040c3930a17ac3cf475a26688bd9c11b87ddfed37a3064259312338687';
const NAME = 'tether';

/** Settings the app needs; see docs/milestone-1-findings.md. */
const SETTINGS = {
  FLOCI_DOCKER_NETWORK: NAME,
  FLOCI_HOSTNAME: HOSTNAME,
  FLOCI_SERVICES_CLOUDFORMATION_ALLOW_STUB_UNSUPPORTED_RESOURCE_TYPES: 'false',
  FLOCI_SERVICES_RDS_ENDPOINTS_IN_VPC: 'true',
  FLOCI_TLS_ENABLED: 'true',
  FLOCI_DNS_SPOOF_AWS_ENDPOINTS: 'true',
};

const RUN_OPTIONS = [
  '--network', NAME,
  '--publish', `${LOOPBACK}:${PORT}:${PORT}`,
  '--volume', '/var/run/docker.sock:/var/run/docker.sock',
  ...Object.entries(SETTINGS).flatMap(([key, value]) => ['--env', `${key}=${value}`]),
];

/** Marks a container with what it was started with, so that only a matching one is reused. */
const LABEL = 'tether.config';
const CONFIG = createHash('sha256').update(JSON.stringify([IMAGE, RUN_OPTIONS])).digest('hex');

const REMOVE_HINT = `Remove it with: docker rm --force --volumes ${NAME}`;

function docker(...args: string[]) {
  const result = spawnSync('docker', args, { encoding: 'utf8' });
  return {
    ok: result.status === 0,
    missing: (result.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT',
    stdout: result.stdout?.trim() ?? '',
    stderr: result.stderr?.trim() || result.error?.message || '',
  };
}

function mustDocker(...args: string[]): void {
  const result = docker(...args);
  if (!result.ok) throw new Error(`Could not start Floci: ${result.stderr}`);
}

function checkDocker(): void {
  const result = docker('info');
  if (result.ok) return;
  if (result.missing) throw new Error('Docker is not installed, or `docker` is not on your PATH.');
  throw new Error(`Docker is not running. Start Docker and try again.\n${result.stderr}`);
}

type Container = { state: 'absent' } | { state: 'running' | 'stopped'; config: string };

function inspect(): Container {
  const format = `{{.State.Running}} {{index .Config.Labels "${LABEL}"}}`;
  const result = docker('container', 'inspect', '--format', format, NAME);
  if (!result.ok) return { state: 'absent' };
  const [running, config = ''] = result.stdout.split(' ');
  return { state: running === 'true' ? 'running' : 'stopped', config };
}

function remove(): void {
  docker('rm', '--force', '--volumes', NAME);
}

function create(): void {
  if (!docker('network', 'inspect', NAME).ok) mustDocker('network', 'create', NAME);
  try {
    mustDocker('run', '--detach', '--name', NAME, '--label', `${LABEL}=${CONFIG}`, ...RUN_OPTIONS, IMAGE);
  } catch (error) {
    // `docker run` leaves the container behind when, for example, the port is taken.
    remove();
    throw error;
  }
}

async function healthy(): Promise<boolean> {
  try {
    const response = await fetch(`http://${LOOPBACK}:${PORT}/_floci/health`, {
      signal: AbortSignal.timeout(2000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitUntilHealthy(): Promise<boolean> {
  const seconds = Number(process.env.TETHER_HEALTH_TIMEOUT_SECONDS || 90);
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    if (inspect().state !== 'running') return false;
    if (await healthy()) return true;
    await sleep(500);
  }
  return false;
}

/** Starts Floci, or reuses the one already running, and returns its address once it is healthy. */
export async function startFloci(): Promise<string> {
  checkDocker();

  const container = inspect();
  if (container.state !== 'absent') {
    if (container.config !== CONFIG) {
      throw new Error(`The "${NAME}" container was not started by this version of Tether. ${REMOVE_HINT}`);
    }
    if (container.state === 'stopped') throw new Error(`A stopped "${NAME}" container exists. ${REMOVE_HINT}`);
  }
  const created = container.state === 'absent';
  if (created) create();

  if (!(await waitUntilHealthy())) {
    const logs = docker('logs', '--tail', '50', NAME);
    if (created) remove();
    throw new Error(
      `Floci did not become healthy. Its last log lines:\n${[logs.stdout, logs.stderr].filter(Boolean).join('\n')}`,
    );
  }
  return ENDPOINT;
}
