import { spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { ENDPOINT, HOSTNAME, PORT } from './emulator.ts';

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

function docker(...args: string[]) {
  const result = spawnSync('docker', args, { encoding: 'utf8' });
  return {
    ok: result.status === 0,
    stdout: result.stdout?.trim() ?? '',
    stderr: result.stderr?.trim() || result.error?.message || '',
  };
}

function mustDocker(...args: string[]): string {
  const result = docker(...args);
  if (!result.ok) throw new Error(`Could not start Floci: ${result.stderr}`);
  return result.stdout;
}

/** 'true' or 'false' for an existing container, undefined when there is none. */
function running(): string | undefined {
  const result = docker('container', 'inspect', '--format', '{{.State.Running}}', NAME);
  return result.ok ? result.stdout : undefined;
}

function create(): void {
  if (!docker('network', 'inspect', NAME).ok) mustDocker('network', 'create', NAME);
  const result = docker(
    'run', '--detach', '--name', NAME, '--network', NAME,
    '--publish', `127.0.0.1:${PORT}:${PORT}`,
    '--volume', '/var/run/docker.sock:/var/run/docker.sock',
    ...Object.entries(SETTINGS).flatMap(([key, value]) => ['--env', `${key}=${value}`]),
    IMAGE,
  );
  if (!result.ok) {
    // `docker run` leaves the container behind when, for example, the port is taken.
    docker('rm', '--force', '--volumes', NAME);
    throw new Error(`Could not start Floci: ${result.stderr}`);
  }
}

async function healthy(): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${PORT}/_floci/health`, {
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
    if (running() !== 'true') return false;
    if (await healthy()) return true;
    await sleep(500);
  }
  return false;
}

/** Starts Floci, or reuses the one already running, and returns its address once it is healthy. */
export async function startFloci(): Promise<string> {
  if (!docker('info').ok) {
    throw new Error('Docker is not running. Start Docker and try again.');
  }

  const state = running();
  if (state === 'false') {
    throw new Error(`A stopped "${NAME}" container exists. Remove it with: docker rm --force --volumes ${NAME}`);
  }
  if (state === undefined) create();

  if (!(await waitUntilHealthy())) {
    const logs = docker('logs', '--tail', '50', NAME);
    if (state === undefined) docker('rm', '--force', '--volumes', NAME);
    throw new Error(
      `Floci did not become healthy. Its last log lines:\n${[logs.stdout, logs.stderr].filter(Boolean).join('\n')}`,
    );
  }
  return ENDPOINT;
}
