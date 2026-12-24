import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { tether } from './helpers.ts';

/** A developer shell pointed firmly at real AWS. */
const REAL_SHELL = {
  AWS_PROFILE: 'production',
  AWS_DEFAULT_PROFILE: 'production',
  AWS_ACCESS_KEY_ID: 'AKIAREALKEY',
  AWS_SECRET_ACCESS_KEY: 'real-secret',
  AWS_SESSION_TOKEN: 'real-token',
  AWS_CONFIG_FILE: '/home/dev/.aws/config',
  AWS_SHARED_CREDENTIALS_FILE: '/home/dev/.aws/credentials',
  AWS_REGION: 'eu-west-3',
  AWS_ENDPOINT_URL_DYNAMODB: 'https://dynamodb.eu-west-3.amazonaws.com',
  AWS_ROLE_ARN: 'arn:aws:iam::123456789012:role/admin',
  AWS_WEB_IDENTITY_TOKEN_FILE: '/home/dev/token',
  CDK_DEFAULT_ACCOUNT: '123456789012',
  CDK_DEFAULT_REGION: 'eu-west-3',
};

/** Evaluates `tether env` in the developer's shell and returns the variables that result. */
function shellAfterEval(script: string): Record<string, string> {
  const output = execFileSync('sh', ['-c', `${script}\nenv`], {
    env: { PATH: process.env.PATH, ...REAL_SHELL },
    encoding: 'utf8',
  });
  return Object.fromEntries(output.split('\n').filter(Boolean).map((line) => {
    const at = line.indexOf('=');
    return [line.slice(0, at), line.slice(at + 1)];
  }));
}

function env() {
  const result = tether(['env'], { env: REAL_SHELL });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('none of the shell\'s profile or credentials come through', () => {
  const printed = env();
  const shell = shellAfterEval(printed);
  const values = Object.values(shell);
  for (const secret of ['production', 'AKIAREALKEY', 'real-secret', 'real-token', '123456789012', 'eu-west-3']) {
    assert.ok(!values.some((value) => value.includes(secret)), `${secret} came through`);
  }
  for (const name of [
    'AWS_PROFILE', 'AWS_DEFAULT_PROFILE', 'AWS_SESSION_TOKEN', 'AWS_ROLE_ARN',
    'AWS_WEB_IDENTITY_TOKEN_FILE', 'AWS_ENDPOINT_URL_DYNAMODB',
  ]) {
    assert.equal(shell[name], undefined, `${name} is still set`);
  }
});

test('config and credentials files, endpoints, credentials, region and account point at the emulator', () => {
  const shell = shellAfterEval(env());
  const expected = {
    AWS_CONFIG_FILE: '/dev/null',
    AWS_SHARED_CREDENTIALS_FILE: '/dev/null',
    AWS_ACCESS_KEY_ID: 'test',
    AWS_SECRET_ACCESS_KEY: 'test',
    AWS_REGION: 'us-east-1',
    AWS_DEFAULT_REGION: 'us-east-1',
    AWS_ENDPOINT_URL: 'http://localhost.floci.io:4566',
    AWS_ENDPOINT_URL_S3: 'http://s3.localhost.floci.io:4566',
    AWS_EC2_METADATA_DISABLED: 'true',
    CDK_DEFAULT_ACCOUNT: '000000000000',
    CDK_DEFAULT_REGION: 'us-east-1',
  };
  for (const [name, value] of Object.entries(expected)) assert.equal(shell[name], value, name);
});

test('a proxy in the shell is not used to reach the emulator', () => {
  const result = tether(['env'], { env: { HTTPS_PROXY: 'http://proxy.example:3128', NO_PROXY: 'internal.example' } });
  const shell = shellAfterEval(result.stdout);
  assert.equal(shell.NO_PROXY, 'internal.example,localhost,127.0.0.1,.localhost.floci.io');
  assert.equal(shell.no_proxy, shell.NO_PROXY);
});
