import { MongoClient, type Collection, type Db, type ObjectId } from 'mongodb';
import type {
  ItemStatus,
  PantryAttributes,
  PantryCategory,
  StorageZone
} from '@smart-pantry/shared/schemas';

export const PANTRY_COLLECTION_NAME = 'pantry_items';

export interface PantryItemDocument {
  _id: ObjectId;
  userId: string;
  name: string;
  category: PantryCategory;
  barcode: string | null;
  storageZone: StorageZone;
  status: ItemStatus;
  openedAt: Date | null;
  expiresAt: Date;
  purgeAt: Date;
  attributes: PantryAttributes;
  createdAt: Date;
  updatedAt: Date;
}

export interface DatabaseConnection {
  client: MongoClient;
  db: Db;
  pantryCollection: Collection<PantryItemDocument>;
  close: () => Promise<void>;
}

export async function connectDatabase(
  uri: string,
  dbName: string
): Promise<DatabaseConnection> {
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(dbName);
  const pantryCollection = db.collection<PantryItemDocument>(PANTRY_COLLECTION_NAME);

  return {
    client,
    db,
    pantryCollection,
    close: async () => {
      await client.close();
    }
  };
}
