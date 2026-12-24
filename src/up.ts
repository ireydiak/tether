import { startFloci } from './floci.ts';

export async function up(): Promise<void> {
  const address = await startFloci();
  console.log(`Floci is ready at ${address}`);
}
