import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { childEnv } from './child-env.ts';
import { ACCOUNT, REGION } from './emulator.ts';

export type StackOutputs = Record<string, Record<string, string>>;

/** Runs the app's own CDK CLI. Its progress and errors go to stderr, leaving stdout to Tether. */
function cdk(...args: string[]): void {
  const result = spawnSync('npx', ['--no', '--', 'cdk', ...args], {
    env: childEnv(),
    stdio: ['inherit', process.stderr, 'inherit'],
  });
  if (result.error) throw new Error(`Could not run CDK: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`cdk ${args[0]} failed, see its output above.`);
}

/** Bootstraps and deploys every stack of the CDK app in the current directory into the emulator. */
export function deploy(): StackOutputs {
  const directory = mkdtempSync(join(tmpdir(), 'tether-'));
  const outputsFile = join(directory, 'outputs.json');
  try {
    cdk('bootstrap', `aws://${ACCOUNT}/${REGION}`);
    cdk('deploy', '--all', '--require-approval', 'never', '--outputs-file', outputsFile);
    return JSON.parse(readFileSync(outputsFile, 'utf8'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
