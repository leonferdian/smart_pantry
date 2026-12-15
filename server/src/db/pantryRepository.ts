import { ObjectId, type Collection, type Filter } from 'mongodb';
import type {
  ItemStatus,
  PantryItemDTO,
  StorageZone
} from '@smart-pantry/shared/schemas';
import type {
  PantryUpdatePayload,
  PreparedPantryCreateData
} from '@smart-pantry/shared/domain';
import type { PantryItemDocument } from './client.js';

export function toPantryItemDTO(doc: PantryItemDocument): PantryItemDTO {
  return {
    id: doc._id.toHexString(),
    userId: doc.userId,
    name: doc.name,
    category: doc.category,
    barcode: doc.barcode,
    storageZone: doc.storageZone,
    status: doc.status,
    openedAt: doc.openedAt ? doc.openedAt.toISOString() : null,
    expiresAt: doc.expiresAt.toISOString(),
    purgeAt: doc.purgeAt.toISOString(),
    attributes: doc.attributes,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString()
  };
}

export interface ListPantryItemsFilter {
  userId: string;
  storageZone?: StorageZone;
  status?: ItemStatus;
  includeConsumed?: boolean;
}

export class PantryRepository {
  constructor(private readonly collection: Collection<PantryItemDocument>) {}

  async list(filter: ListPantryItemsFilter): Promise<PantryItemDTO[]> {
    const query: Filter<PantryItemDocument> = {
      userId: filter.userId
    };

    if (filter.storageZone) {
      query.storageZone = filter.storageZone;
    }

    if (filter.status) {
      query.status = filter.status;
    } else if (!filter.includeConsumed) {
      query.status = { $ne: 'consumed' };
    }

    const docs = await this.collection
      .find(query)
      .sort({ expiresAt: 1 })
      .toArray();

    return docs.map(toPantryItemDTO);
  }

  async findById(id: string, userId?: string): Promise<PantryItemDocument | null> {
    const query: Filter<PantryItemDocument> = { _id: new ObjectId(id) };
    if (userId) {
      query.userId = userId;
    }
    return this.collection.findOne(query);
  }

  async create(
    data: PreparedPantryCreateData,
    now: Date = new Date()
  ): Promise<PantryItemDTO> {
    const doc: PantryItemDocument = {
      _id: new ObjectId(),
      userId: data.userId,
      name: data.name,
      category: data.category,
      barcode: data.barcode,
      storageZone: data.storageZone,
      status: data.status,
      openedAt: data.openedAt,
      expiresAt: data.expiresAt,
      purgeAt: data.purgeAt,
      attributes: data.attributes,
      createdAt: now,
      updatedAt: now
    };

    await this.collection.insertOne(doc);
    return toPantryItemDTO(doc);
  }

  async update(
    id: string,
    patch: PantryUpdatePayload,
    userId?: string,
    now: Date = new Date()
  ): Promise<PantryItemDTO | null> {
    const query: Filter<PantryItemDocument> = { _id: new ObjectId(id) };
    if (userId) {
      query.userId = userId;
    }

    const updated = await this.collection.findOneAndUpdate(
      query,
      {
        $set: {
          ...patch,
          updatedAt: now
        }
      },
      { returnDocument: 'after' }
    );

    return updated ? toPantryItemDTO(updated) : null;
  }

  async delete(id: string, userId?: string): Promise<boolean> {
    const query: Filter<PantryItemDocument> = { _id: new ObjectId(id) };
    if (userId) {
      query.userId = userId;
    }
    const result = await this.collection.deleteOne(query);
    return result.deletedCount === 1;
  }
}
