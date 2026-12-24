import type { SQSBatchResponse, SQSEvent, SQSRecord } from 'aws-lambda';

/** Processes each record and reports only the failed ones back to SQS. */
export async function processBatch(
  event: SQSEvent,
  handle: (record: SQSRecord) => Promise<void>,
): Promise<SQSBatchResponse> {
  const results = await Promise.allSettled(event.Records.map(handle));
  return {
    batchItemFailures: results.flatMap((result, index) => {
      if (result.status === 'fulfilled') return [];
      console.error(result.reason);
      return [{ itemIdentifier: event.Records[index].messageId }];
    }),
  };
}
