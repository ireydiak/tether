import { existsSync } from 'node:fs';
import { deploy } from './cdk.ts';
import { startFloci } from './floci.ts';

export async function up(): Promise<void> {
  // The CDK CLI reads cdk.json from the current directory only.
  if (!existsSync('cdk.json')) {
    throw new Error('This is not a CDK app: there is no cdk.json in the current directory.');
  }
  const address = await startFloci();
  console.log(`Floci is ready at ${address}`);
  for (const [stack, outputs] of Object.entries(deploy())) {
    for (const [name, value] of Object.entries(outputs)) console.log(`${stack}.${name} = ${value}`);
  }
}
