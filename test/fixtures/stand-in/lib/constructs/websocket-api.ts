import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { WebSocketLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Construct } from 'constructs';
import { NodeFunction } from './node-function';
import { QueueWorker } from './queue-worker';
import { Storage } from './storage';

/** sendMessage -> Lambda -> SQS -> Lambda -> DynamoDB and a reply over the socket. */
export class WebSocketApi extends Construct {
  readonly stage: apigwv2.WebSocketStage;

  constructor(scope: Construct, id: string, { storage }: { storage: Storage }) {
    super(scope, id);

    const api = new apigwv2.WebSocketApi(this, 'Api', { routeSelectionExpression: '$request.body.action' });
    this.stage = new apigwv2.WebSocketStage(this, 'Stage', {
      webSocketApi: api,
      stageName: 'ws',
      autoDeploy: true,
    });

    const worker = new NodeFunction(this, 'MessageWorker', 'ws-worker.ts', {
      environment: { TABLE_NAME: storage.table.tableName, CALLBACK_URL: this.stage.callbackUrl },
    });
    storage.table.grantWriteData(worker);
    this.stage.grantManagementApiAccess(worker);
    const jobs = new QueueWorker(this, 'MessageJobs', { worker });

    const producer = new NodeFunction(this, 'Producer', 'ws-producer.ts', {
      environment: { QUEUE_URL: jobs.queue.queueUrl },
    });
    jobs.queue.grantSendMessages(producer);

    api.addRoute('sendMessage', {
      integration: new WebSocketLambdaIntegration('SendMessage', producer),
    });
  }
}
