import { Signer } from '@aws-sdk/rds-signer';
import { Client } from 'pg';
import { env } from './env';

export async function withDb<T>(run: (db: Client) => Promise<T>): Promise<T> {
  const host = env('DB_HOST');
  const port = Number(env('DB_PORT'));
  const user = env('DB_USER');
  const signer = new Signer({ hostname: host, port, username: user });

  const db = new Client({
    host,
    port,
    user,
    database: env('DB_NAME'),
    password: await signer.getAuthToken(),
    ssl: true,
    connectionTimeoutMillis: 5000,
  });
  await db.connect();
  try {
    return await run(db);
  } finally {
    await db.end();
  }
}
