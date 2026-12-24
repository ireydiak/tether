import { withDb } from './shared/db';

export async function handler(): Promise<{ migrated: true }> {
  await withDb((db) =>
    db.query('CREATE TABLE IF NOT EXISTS items (id text PRIMARY KEY, body text NOT NULL)'),
  );
  return { migrated: true };
}
