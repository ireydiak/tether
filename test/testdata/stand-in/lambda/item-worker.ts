import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { SQSBatchResponse, SQSEvent } from 'aws-lambda';
import { processBatch } from './shared/batch';
import { withDb } from './shared/db';
import { env } from './shared/env';

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const s3 = new S3Client({});
const ssm = new SSMClient({});

export async function handler(event: SQSEvent): Promise<SQSBatchResponse> {
  return processBatch(event, async (record) => {
    const { id, text } = JSON.parse(record.body) as { id: string; text: string };
    const parameter = await ssm.send(new GetParameterCommand({ Name: env('GREETING_PARAMETER') }));
    const body = `${parameter.Parameter?.Value} ${text}`;

    await dynamo.send(new PutCommand({ TableName: env('TABLE_NAME'), Item: { pk: `item#${id}`, body } }));
    await s3.send(new PutObjectCommand({ Bucket: env('BUCKET_NAME'), Key: `items/${id}.txt`, Body: body }));
    await withDb((db) =>
      db.query('INSERT INTO items (id, body) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [id, body]),
    );
  });
}
