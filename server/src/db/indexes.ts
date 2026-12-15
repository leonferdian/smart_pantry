import type { Collection } from 'mongodb';
import type { PantryItemDocument } from './client.js';

export async function ensurePantryIndexes(
  collection: Collection<PantryItemDocument>
): Promise<void> {
  await collection.createIndex(
    { userId: 1, expiresAt: 1 },
    { name: 'idx_user_expires' }
  );
  await collection.createIndex(
    { purgeAt: 1 },
    { expireAfterSeconds: 0, name: 'idx_purge_ttl' }
  );
}
