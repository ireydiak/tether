import * as cdk from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as wafv2 from 'aws-cdk-lib/aws-wafv2';
import { Construct } from 'constructs';

interface EdgeProps {
  restApi: apigateway.RestApi;
  webSocketStage: apigwv2.WebSocketStage;
}

/**
 * CloudFront in front of both APIs, and a regional firewall on the REST stage.
 * AWS WAF cannot be attached to a WebSocket API, and a CloudFront-scoped web ACL
 * would force a second stack in us-east-1.
 */
export class Edge extends Construct {
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, { restApi, webSocketStage }: EdgeProps) {
    super(scope, id);
    const stack = cdk.Stack.of(this);

    const behavior = {
      allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
      cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
      originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
    };

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      defaultBehavior: { ...behavior, origin: new origins.RestApiOrigin(restApi) },
      additionalBehaviors: {
        // The path matches the stage name, so it reaches the WebSocket stage unchanged.
        [`/${webSocketStage.stageName}`]: {
          ...behavior,
          origin: new origins.HttpOrigin(
            `${webSocketStage.api.apiId}.execute-api.${stack.region}.${stack.urlSuffix}`,
          ),
        },
      },
    });

    const visibility = (metricName: string) => ({
      cloudWatchMetricsEnabled: true,
      sampledRequestsEnabled: true,
      metricName,
    });
    const firewall = new wafv2.CfnWebACL(this, 'Firewall', {
      scope: 'REGIONAL',
      defaultAction: { allow: {} },
      visibilityConfig: visibility('firewall'),
      rules: [
        {
          name: 'common',
          priority: 0,
          overrideAction: { none: {} },
          statement: {
            managedRuleGroupStatement: { vendorName: 'AWS', name: 'AWSManagedRulesCommonRuleSet' },
          },
          visibilityConfig: visibility('common'),
        },
        {
          name: 'rate-limit',
          priority: 1,
          action: { block: {} },
          statement: { rateBasedStatement: { limit: 1000, aggregateKeyType: 'IP' } },
          visibilityConfig: visibility('rate-limit'),
        },
      ],
    });
    new wafv2.CfnWebACLAssociation(this, 'FirewallAssociation', {
      webAclArn: firewall.attrArn,
      resourceArn: restApi.deploymentStage.stageArn,
    });
  }
}
