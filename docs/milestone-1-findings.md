# Milestone 1: does a CDK app like ours run on Floci?

Checked on 2026-12-24 with `~/Dev/git/some-cdk-app` (a stand-in, not the team's app) against
`floci/floci:latest` (floci/floci@sha256:a1e100040c3930a17ac3cf475a26688bd9c11b87ddfed37a3064259312338687).

## Works, verified by `scripts/redeploy.sh`

- `cdk bootstrap` and `cdk deploy` of one stack, including VPC, RDS and RDS Proxy.
- REST request, Lambda, SQS, Lambda, then DynamoDB, S3 and PostgreSQL (IAM authentication over TLS).
  The migration connected and ran, but the smoke test does not read the worker's PostgreSQL row back,
  so that insert is unverified.
- Parameter Store read from a Lambda.
- WebSocket message, Lambda, SQS, Lambda, DynamoDB, reply over the socket.
- CloudFront in front of the REST API (checked by hand).

## Needed for it to work

| Setting or step | Why |
|---|---|
| `FLOCI_SERVICES_RDS_ENDPOINTS_IN_VPC=true` | Otherwise the proxy listens on 7001, not 5432 |
| `FLOCI_DNS_SPOOF_AWS_ENDPOINTS=true` and `FLOCI_TLS_ENABLED=true` | Hard-coded `amazonaws.com` URLs resolve to Floci inside Lambdas |
| `FLOCI_HOSTNAME=localhost.floci.io` | With TLS on, other hostnames fail certificate checks for S3 |
| Rewrite the WebSocket `CALLBACK_URL` after deploy (`scripts/patch-local.ts`) | The reply API returned 403 on the execute-api hostnames; only the `/execute-api/{apiId}/{stage}` path worked |

The tool has to do all four. The last one is a post-deploy change to the developer's resources.

## Problems

- **CloudFront in front of the WebSocket API fails.** Local clients must connect to API Gateway.
- **Strict ignored-property checking cannot be used.** With
  `FLOCI_SERVICES_CLOUDFORMATION_ALLOW_IGNORED_PROPERTIES=false`, `cdk bootstrap` itself fails.
  The stub check stays strict. Ignored properties are only visible as warnings in Floci's log
  (seen for IAM::Policy PolicyDocument, RDS::DBInstance, VPCEndpoint tags, EIP and the bootstrap bucket),
  so the tool should surface them.

## Not checked

- IAM enforcement was off. Lambda policies exist with their actions, but nothing shows they are enforced
  correctly, and the PolicyDocument warning is unexplained.
- WAF (documented as not enforced), hot reload, seeding, Live Mode.
- The team's real CDK app.
