import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { SQSBatchResponse, SQSEvent } from 'aws-lambda';
import { processBatch } from './shared/batch';
import { env } from './shared/env';

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sockets = new ApiGatewayManagementApiClient({ endpoint: env('CALLBACK_URL') });

export async function handler(event: SQSEvent): Promise<SQSBatchResponse> {
  return processBatch(event, async (record) => {
    const { connectionId, payload } = JSON.parse(record.body) as { connectionId: string; payload: string };
    await dynamo.send(
      new PutCommand({ TableName: env('TABLE_NAME'), Item: { pk: `message#${record.messageId}`, payload } }),
    );
    await sockets.send(
      new PostToConnectionCommand({ ConnectionId: connectionId, Data: JSON.stringify({ echo: payload }) }),
    );
  });
}
