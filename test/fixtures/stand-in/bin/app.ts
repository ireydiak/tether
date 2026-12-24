import * as cdk from 'aws-cdk-lib';
import { SomeStack } from '../lib/some-stack';

const app = new cdk.App();
new SomeStack(app, 'SomeCdkApp', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },
});
