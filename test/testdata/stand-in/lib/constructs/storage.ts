import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';

/** Data stores and plain configuration. Everything is destroyable: this is a throwaway app. */
export class Storage extends Construct {
  readonly table: dynamodb.TableV2;
  readonly assets: s3.Bucket;
  readonly greeting: ssm.StringParameter;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.table = new dynamodb.TableV2(this, 'Items', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    this.assets = new s3.Bucket(this, 'Assets', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // SecureString parameters cannot be created by CloudFormation, so only plain config lives here.
    this.greeting = new ssm.StringParameter(this, 'Greeting', { stringValue: 'hello' });
  }
}
