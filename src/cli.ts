#!/usr/bin/env node
import { up } from './up.ts';

const USAGE = 'Usage: tether up';

async function main(): Promise<void> {
  const [command] = process.argv.slice(2);
  if (command === 'up') return up();
  throw new Error(USAGE);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
