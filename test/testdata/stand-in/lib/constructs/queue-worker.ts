import * as cdk from 'aws-cdk-lib';
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';

/** A queue, its dead-letter queue and the function that consumes it. */
export class QueueWorker extends Construct {
  readonly queue: sqs.Queue;

  constructor(scope: Construct, id: string, props: { worker: NodejsFunction }) {
    super(scope, id);

    const deadLetters = new sqs.Queue(this, 'DeadLetters', { enforceSSL: true });
    this.queue = new sqs.Queue(this, 'Queue', {
      enforceSSL: true,
      visibilityTimeout: cdk.Duration.seconds(60),
      deadLetterQueue: { queue: deadLetters, maxReceiveCount: 3 },
    });

    props.worker.addEventSource(
      new SqsEventSource(this.queue, { batchSize: 10, reportBatchItemFailures: true }),
    );
  }
}
