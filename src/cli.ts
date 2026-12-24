#!/usr/bin/env node
import { shellEnv } from './child-env.ts';
import { up } from './up.ts';

const USAGE = 'Usage: tether <up|env>';

async function main(): Promise<void> {
  const [command] = process.argv.slice(2);
  if (command === 'up') return up();
  if (command === 'env') return console.log(shellEnv());
  throw new Error(USAGE);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
