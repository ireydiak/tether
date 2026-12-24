import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';
import { Database } from './database';
import { NodeFunction } from './node-function';
import { QueueWorker } from './queue-worker';
import { Storage } from './storage';

interface RestApiProps {
  vpc: ec2.IVpc;
  storage: Storage;
  database: Database;
}

/** POST /items -> Lambda -> SQS -> Lambda -> DynamoDB, S3 and PostgreSQL. */
export class RestApi extends Construct {
  readonly api: apigateway.RestApi;
  readonly jobs: QueueWorker;

  constructor(scope: Construct, id: string, { storage, database }: RestApiProps) {
    super(scope, id);

    const worker = database.clientFunction('ItemWorker', 'item-worker.ts', {
      TABLE_NAME: storage.table.tableName,
      BUCKET_NAME: storage.assets.bucketName,
      GREETING_PARAMETER: storage.greeting.parameterName,
    });
    storage.table.grantWriteData(worker);
    storage.assets.grantPut(worker);
    storage.greeting.grantRead(worker);
    this.jobs = new QueueWorker(this, 'ItemJobs', { worker });

    const producer = new NodeFunction(this, 'Producer', 'rest-producer.ts', {
      environment: { QUEUE_URL: this.jobs.queue.queueUrl },
    });
    this.jobs.queue.grantSendMessages(producer);

    this.api = new apigateway.RestApi(this, 'Api', {
      deployOptions: { stageName: 'prod', throttlingRateLimit: 50, throttlingBurstLimit: 100 },
      cloudWatchRole: false,
    });
    this.api.root.addResource('items').addMethod('POST', new apigateway.LambdaIntegration(producer));
  }
}
