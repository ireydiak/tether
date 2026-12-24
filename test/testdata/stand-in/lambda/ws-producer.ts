import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import type { APIGatewayProxyResultV2, APIGatewayProxyWebsocketEventV2 } from 'aws-lambda';
import { env } from './shared/env';

const sqs = new SQSClient({});

export async function handler(event: APIGatewayProxyWebsocketEventV2): Promise<APIGatewayProxyResultV2> {
  await sqs.send(
    new SendMessageCommand({
      QueueUrl: env('QUEUE_URL'),
      MessageBody: JSON.stringify({
        connectionId: event.requestContext.connectionId,
        payload: event.body,
      }),
    }),
  );
  return { statusCode: 200 };
}
