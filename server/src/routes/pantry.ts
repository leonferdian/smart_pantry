import type { FastifyInstance } from 'fastify';
import {
  createPantryItemSchema,
  itemIdParamsSchema,
  itemUserQuerySchema,
  listPantryItemsQuerySchema,
  updatePantryItemSchema
} from '@smart-pantry/shared/schemas';
import { applyCreateDefaults, applyItemUpdate } from '@smart-pantry/shared/domain';
import { PantryRepository, toPantryItemDTO } from '../db/pantryRepository.js';

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export async function registerPantryRoutes(
  app: FastifyInstance,
  repository: PantryRepository
): Promise<void> {
  app.get('/api/items', async (request) => {
    const query = listPantryItemsQuerySchema.parse(request.query);
    return repository.list({
      userId: query.userId,
      storageZone: query.storageZone,
      status: query.status,
      includeConsumed: query.includeConsumed
    });
  });

  app.get('/api/items/:id', async (request) => {
    const { id } = itemIdParamsSchema.parse(request.params);
    const { userId } = itemUserQuerySchema.parse(request.query);
    const doc = await repository.findById(id, userId);
    if (!doc) {
      throw new HttpError(404, `Pantry item ${id} not found`);
    }
    return toPantryItemDTO(doc);
  });

  app.post('/api/items', async (request, reply) => {
    const input = createPantryItemSchema.parse(request.body);
    const prepared = applyCreateDefaults(input);
    const created = await repository.create(prepared);
    return reply.code(201).send(created);
  });

  app.patch('/api/items/:id', async (request) => {
    const { id } = itemIdParamsSchema.parse(request.params);
    const { userId } = itemUserQuerySchema.parse(request.query);
    const patch = updatePantryItemSchema.parse(request.body);

    const existing = await repository.findById(id, userId);
    if (!existing) {
      throw new HttpError(404, `Pantry item ${id} not found`);
    }

    const updatePayload = applyItemUpdate(existing, patch);
    const updated = await repository.update(id, updatePayload, userId);
    if (!updated) {
      throw new HttpError(404, `Pantry item ${id} not found`);
    }
    return updated;
  });

  app.delete('/api/items/:id', async (request, reply) => {
    const { id } = itemIdParamsSchema.parse(request.params);
    const { userId } = itemUserQuerySchema.parse(request.query);
    const deleted = await repository.delete(id, userId);
    if (!deleted) {
      throw new HttpError(404, `Pantry item ${id} not found`);
    }
    return reply.code(204).send();
  });
}
