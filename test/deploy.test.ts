import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { DynamoDBClient, GetItemCommand } from '@aws-sdk/client-dynamodb';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { docker, fixture, installFixture, removeTether, requireNoTether, tether, tetherShell } from './helpers.ts';

let owned = false;
let earlier = new Set<string>();
const running = () => docker('ps', '-q').split('\n').filter(Boolean);
before(() => {
  requireNoTether();
  installFixture('stand-in');
  earlier = new Set(running());
  owned = true;
});
after(() => {
  if (owned) removeTether();
});

async function eventually<T>(check: () => Promise<T>): Promise<T> {
  const deadline = Date.now() + 60_000;
  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await sleep(1000);
    }
  }
}

test('deploys the app in the current directory and serves a REST request end to end', async () => {
  const up = tether(['up'], { cwd: fixture('stand-in') });
  assert.equal(up.status, 0, up.stderr);
  const outputs = Object.fromEntries(
    [...up.stdout.matchAll(/^SomeCdkApp\.(\w+) = (.+)$/gm)].map((match) => [match[1], match[2]]),
  );
  for (const name of ['RestApiUrl', 'TableName', 'BucketName', 'MigrateFunctionName']) {
    assert.ok(outputs[name], `${name} was not printed:\n${up.stdout}`);
  }

  const shell = tetherShell();
  const config = {
    region: shell.AWS_REGION,
    endpoint: shell.AWS_ENDPOINT_URL,
    credentials: { accessKeyId: shell.AWS_ACCESS_KEY_ID, secretAccessKey: shell.AWS_SECRET_ACCESS_KEY },
  };

  const migration = await new LambdaClient(config).send(
    new InvokeCommand({ FunctionName: outputs.MigrateFunctionName }),
  );
  assert.equal(migration.FunctionError, undefined, Buffer.from(migration.Payload ?? []).toString());

  const apiId = new URL(outputs.RestApiUrl).hostname.split('.')[0];
  const response = await fetch(`http://${apiId}.execute-api.localhost.floci.io:4566/prod/items`, {
    method: 'POST',
    body: JSON.stringify({ text: 'from the test' }),
  });
  const body = await response.text();
  assert.equal(response.status, 202, body);
  const { id } = JSON.parse(body);

  const dynamo = new DynamoDBClient(config);
  const item = await eventually(async () => {
    const { Item } = await dynamo.send(
      new GetItemCommand({ TableName: outputs.TableName, Key: { pk: { S: `item#${id}` } } }),
    );
    assert.ok(Item, 'no item yet');
    return Item;
  });
  assert.equal(item.body.S, 'hello from the test');

  const s3 = new S3Client({ ...config, endpoint: shell.AWS_ENDPOINT_URL_S3 });
  const object = await eventually(() =>
    s3.send(new GetObjectCommand({ Bucket: outputs.BucketName, Key: `items/${id}.txt` })),
  );
  assert.equal(await object.Body?.transformToString(), 'hello from the test');
});

test('every port published by Floci and by what it launches is bound to 127.0.0.1', () => {
  const ids = running().filter((id) => !earlier.has(id));
  assert.ok(ids.length > 1, 'expected Floci and what it launched');
  for (const container of JSON.parse(docker('inspect', ...ids))) {
    for (const bindings of Object.values(container.NetworkSettings.Ports ?? {})) {
      for (const { HostIp } of (bindings ?? []) as { HostIp: string }[]) {
        assert.equal(HostIp, '127.0.0.1', `${container.Name} is published on ${HostIp}`);
      }
    }
  }
});
