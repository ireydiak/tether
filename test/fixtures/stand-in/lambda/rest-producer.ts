import { randomUUID } from 'node:crypto';
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { env } from './shared/env';

const sqs = new SQSClient({});

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  let text: unknown;
  try {
    text = JSON.parse(event.body ?? '').text;
  } catch {
    text = undefined;
  }
  if (typeof text !== 'string') {
    return { statusCode: 400, body: JSON.stringify({ message: 'body must be {"text": string}' }) };
  }

  const id = randomUUID();
  await sqs.send(
    new SendMessageCommand({ QueueUrl: env('QUEUE_URL'), MessageBody: JSON.stringify({ id, text }) }),
  );
  return { statusCode: 202, body: JSON.stringify({ id }) };
}
