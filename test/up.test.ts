import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { containerExists, docker, fixture, installFixture, removeTether, requireNoTether, tether } from './helpers.ts';

const APP = fixture('stand-in');
const IMAGE = 'floci/floci@sha256:a1e100040c3930a17ac3cf475a26688bd9c11b87ddfed37a3064259312338687';

let owned = false;
before(() => {
  requireNoTether();
  installFixture('stand-in');
  owned = true;
});
after(() => {
  if (owned) removeTether();
});

test('says so when Docker is not running', () => {
  const { status, stderr } = tether(['up'], { cwd: APP, env: { DOCKER_HOST: 'unix:///nonexistent/docker.sock' } });
  assert.notEqual(status, 0);
  assert.match(stderr, /Docker is not running/);
  assert.match(stderr, /nonexistent\/docker\.sock/);
});

test('says so when Floci never becomes healthy, and leaves nothing behind', () => {
  const { status, stderr } = tether(['up'], { cwd: APP, env: { TETHER_HEALTH_TIMEOUT_SECONDS: '0' } });
  assert.notEqual(status, 0);
  assert.match(stderr, /Floci did not become healthy/);
  assert.equal(containerExists(), false);
});

test('will not reuse a "tether" container it did not configure', () => {
  docker('run', '--detach', '--name', 'tether', '--publish', '4566:4566', IMAGE);
  try {
    const { status, stderr } = tether(['up'], { cwd: APP });
    assert.notEqual(status, 0);
    assert.match(stderr, /was not started by this version of Tether/);
  } finally {
    docker('rm', '--force', '--volumes', 'tether');
  }
});

test('says why when Docker cannot be run at all', () => {
  const { status, stderr } = tether(['up'], { cwd: APP, env: { PATH: '/nonexistent' } });
  assert.notEqual(status, 0);
  assert.match(stderr, /Docker is not installed/);
});

test('starts Floci, waits until it is healthy and prints its local address', async () => {
  const { status, stdout, stderr } = tether(['up'], { cwd: APP });
  assert.equal(status, 0, stderr);
  assert.match(stdout, /http:\/\/localhost\.floci\.io:4566/);
  const health = await fetch('http://127.0.0.1:4566/_floci/health');
  assert.equal(health.status, 200);
});

test('runs a pinned image with the settings the app needs, reachable from this machine only', () => {
  const [container] = JSON.parse(docker('inspect', 'tether'));
  assert.match(container.Config.Image, /^floci\/floci@sha256:[0-9a-f]{64}$/);

  const bindings = Object.values(container.HostConfig.PortBindings).flat() as { HostIp: string }[];
  assert.ok(bindings.length > 0);
  for (const binding of bindings) assert.equal(binding.HostIp, '127.0.0.1');

  for (const setting of [
    'FLOCI_SERVICES_RDS_ENDPOINTS_IN_VPC=true',
    'FLOCI_TLS_ENABLED=true',
    'FLOCI_DNS_SPOOF_AWS_ENDPOINTS=true',
    'FLOCI_HOSTNAME=localhost.floci.io',
    'FLOCI_SERVICES_CLOUDFORMATION_ALLOW_STUB_UNSUPPORTED_RESOURCE_TYPES=false',
  ]) {
    assert.ok(container.Config.Env.includes(setting), `missing ${setting}`);
  }
});
