import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as rds from 'aws-cdk-lib/aws-rds';
import { Construct } from 'constructs';
import { NodeFunction } from './node-function';

const DB_USER = 'app';
const DB_NAME = 'app';
const DB_PORT = 5432;

/** PostgreSQL behind an RDS Proxy that only accepts IAM authentication from clients. */
export class Database extends Construct {
  readonly proxy: rds.DatabaseProxy;
  readonly migrate: NodejsFunction;

  constructor(scope: Construct, id: string, private readonly props: { vpc: ec2.IVpc }) {
    super(scope, id);

    const instance = new rds.DatabaseInstance(this, 'Postgres', {
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_16 }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      credentials: rds.Credentials.fromGeneratedSecret(DB_USER),
      databaseName: DB_NAME,
      storageEncrypted: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    this.proxy = instance.addProxy('Proxy', {
      secrets: [instance.secret!],
      vpc: props.vpc,
      iamAuth: true,
      requireTLS: true,
    });

    this.migrate = this.clientFunction('Migrate', 'migrate.ts');
  }

  /** Creates a function inside the VPC that is allowed to connect through the proxy. */
  clientFunction(id: string, entry: string, environment: Record<string, string> = {}): NodejsFunction {
    const fn = new NodeFunction(this, id, entry, {
      vpc: this.props.vpc,
      environment: {
        ...environment,
        DB_HOST: this.proxy.endpoint,
        DB_PORT: String(DB_PORT),
        DB_USER,
        DB_NAME,
      },
    });
    this.proxy.grantConnect(fn, DB_USER);
    this.proxy.connections.allowFrom(fn, ec2.Port.tcp(DB_PORT));
    return fn;
  }
}
