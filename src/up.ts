import { deploy } from './cdk.ts';
import { startFloci } from './floci.ts';

export async function up(): Promise<void> {
  const address = await startFloci();
  console.log(`Floci is ready at ${address}`);
  for (const [stack, outputs] of Object.entries(deploy())) {
    for (const [name, value] of Object.entries(outputs)) console.log(`${stack}.${name} = ${value}`);
  }
}
