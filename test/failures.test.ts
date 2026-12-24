import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { containerExists, fixture, removeTether, requireNoTether, tether } from './helpers.ts';

let owned = false;
before(() => {
  requireNoTether();
  owned = true;
});
after(() => {
  if (owned) removeTether();
});

test('outside a CDK app, says so before Floci is started', () => {
  const empty = mkdtempSync(join(tmpdir(), 'tether-test-'));
  try {
    const { status, stderr } = tether(['up'], { cwd: empty });
    assert.notEqual(status, 0);
    assert.match(stderr, /not a CDK app.*cdk\.json/);
    assert.equal(containerExists(), false);
  } finally {
    rmSync(empty, { recursive: true });
  }
});

test('shows CDK\'s own errors, such as a synth failure, in full', () => {
  const { status, stderr } = tether(['up'], { cwd: fixture('synth-failure') });
  assert.notEqual(status, 0);
  assert.match(stderr, /Error: the stack cannot be built: no table name was configured/);
  assert.match(stderr, /at buildStack .*app\.cjs/);
});

test('names a resource that Floci does not support', () => {
  const { status, stderr } = tether(['up'], { cwd: fixture('unsupported-resource') });
  assert.notEqual(status, 0);
  assert.match(stderr, /Dashboard/);
  assert.match(stderr, /AWS::QuickSight::Dashboard/);
});
