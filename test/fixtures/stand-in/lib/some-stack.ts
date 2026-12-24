import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { Database } from './constructs/database';
import { Edge } from './constructs/edge';
import { Network } from './constructs/network';
import { RestApi } from './constructs/rest-api';
import { Storage } from './constructs/storage';
import { WebSocketApi } from './constructs/websocket-api';

export class SomeStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const network = new Network(this, 'Network');
    const storage = new Storage(this, 'Storage');
    const database = new Database(this, 'Database', { vpc: network.vpc });

    const rest = new RestApi(this, 'Rest', { vpc: network.vpc, storage, database });
    const webSocket = new WebSocketApi(this, 'WebSocket', { storage });
    const edge = new Edge(this, 'Edge', { restApi: rest.api, webSocketStage: webSocket.stage });

    new cdk.CfnOutput(this, 'RestApiUrl', { value: rest.api.url });
    new cdk.CfnOutput(this, 'WebSocketUrl', { value: webSocket.stage.url });
    new cdk.CfnOutput(this, 'DistributionDomain', { value: edge.distribution.distributionDomainName });
    new cdk.CfnOutput(this, 'TableName', { value: storage.table.tableName });
    new cdk.CfnOutput(this, 'BucketName', { value: storage.assets.bucketName });
    new cdk.CfnOutput(this, 'MigrateFunctionName', { value: database.migrate.functionName });
    new cdk.CfnOutput(this, 'ItemQueueUrl', { value: rest.jobs.queue.queueUrl });
  }
}
