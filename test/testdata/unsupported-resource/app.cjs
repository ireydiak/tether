const cdk = require('aws-cdk-lib');

const app = new cdk.App();
const stack = new cdk.Stack(app, 'Unsupported');
new cdk.CfnResource(stack, 'Dashboard', {
  type: 'AWS::QuickSight::Dashboard',
  properties: { AwsAccountId: '000000000000', DashboardId: 'sales', Name: 'sales' },
});
