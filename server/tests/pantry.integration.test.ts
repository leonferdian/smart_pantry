import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { MS_PER_DAY } from '@smart-pantry/shared/domain';
import type { PantryItemDTO } from '@smart-pantry/shared/schemas';
import { buildApp } from '../src/app.js';
import { connectDatabase, type DatabaseConnection } from '../src/db/client.js';
import { ensurePantryIndexes } from '../src/db/indexes.js';
import { PantryRepository } from '../src/db/pantryRepository.js';
import { createOpenFoodFactsService } from '../src/services/openFoodFacts.js';

describe('Smart Pantry API & MongoDB integration tests', () => {
  let mongod: MongoMemoryServer;
  let dbConn: DatabaseConnection;
  let app: FastifyInstance;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    dbConn = await connectDatabase(mongod.getUri(), 'smart_pantry_test');
    await ensurePantryIndexes(dbConn.pantryCollection);

    const pantryRepository = new PantryRepository(dbConn.pantryCollection);
    const mockBarcodeService = createOpenFoodFactsService(async (input) => {
      const url = String(input);
      if (url.includes('3017620422003')) {
        return new Response(
          JSON.stringify({
            status: 1,
            product: {
              product_name: 'Whole Organic Milk',
              brands: 'Horizon Organic',
              quantity: '1 L',
              categories_tags: ['en:dairies', 'en:milks']
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('9999999999999')) {
        return new Response(JSON.stringify({ status: 0 }), {
          status: 404,
          headers: { 'content-type': 'application/json' }
        });
      }
      throw new Error('Network offline');
    });

    app = await buildApp({
      pantryRepository,
      barcodeService: mockBarcodeService,
      logger: false
    });
  });

  afterAll(async () => {
    await app?.close();
    await dbConn?.close();
    await mongod?.stop();
  });

  beforeEach(async () => {
    await dbConn.pantryCollection.deleteMany({});
  });

  it('creates required compound { userId: 1, expiresAt: 1 } and TTL { purgeAt: 1, expireAfterSeconds: 0 } indexes', async () => {
    const indexes = await dbConn.pantryCollection.indexes();

    const compoundIdx = indexes.find(
      (idx) => idx.key.userId === 1 && idx.key.expiresAt === 1
    );
    expect(compoundIdx).toBeDefined();

    const ttlIdx = indexes.find((idx) => idx.key.purgeAt === 1);
    expect(ttlIdx).toBeDefined();
    expect(ttlIdx?.expireAfterSeconds).toBe(0);
  });

  it('supports full CRUD lifecycle sorted by expiresAt and filtered by storageZone', async () => {
    const now = Date.now();
    const milkExpiry = new Date(now + 10 * MS_PER_DAY).toISOString();
    const peasExpiry = new Date(now + 30 * MS_PER_DAY).toISOString();
    const pastaExpiry = new Date(now + 2 * MS_PER_DAY).toISOString();

    const createMilk = await app.inject({
      method: 'POST',
      url: '/api/items',
      payload: {
        userId: 'user-1',
        name: 'Whole Milk',
        category: 'milk_dairy',
        storageZone: 'fridge',
        expiresAt: milkExpiry,
        attributes: { brand: 'Horizon', volume: '1 L' }
      }
    });
    expect(createMilk.statusCode).toBe(201);
    const milk = createMilk.json<PantryItemDTO>();
    expect(milk.status).toBe('sealed');
    expect(milk.openedAt).toBeNull();
    expect(new Date(milk.purgeAt).getTime()).toBe(
      new Date(milk.expiresAt).getTime() + 7 * MS_PER_DAY
    );

    const createPeas = await app.inject({
      method: 'POST',
      url: '/api/items',
      payload: {
        userId: 'user-1',
        name: 'Frozen Peas',
        category: 'frozen_meals',
        storageZone: 'freezer',
        expiresAt: peasExpiry,
        attributes: { weight: '500 g' }
      }
    });
    expect(createPeas.statusCode).toBe(201);

    const createPasta = await app.inject({
      method: 'POST',
      url: '/api/items',
      payload: {
        userId: 'user-1',
        name: 'Fresh Pasta',
        category: 'pantry_dry',
        storageZone: 'pantry',
        expiresAt: pastaExpiry
      }
    });
    expect(createPasta.statusCode).toBe(201);

    // List all items sorted by expiresAt ascending
    const listAll = await app.inject({
      method: 'GET',
      url: '/api/items?userId=user-1'
    });
    expect(listAll.statusCode).toBe(200);
    const items = listAll.json<PantryItemDTO[]>();
    expect(items.map((i) => i.name)).toEqual(['Fresh Pasta', 'Whole Milk', 'Frozen Peas']);

    // Filter by storageZone
    const listFridge = await app.inject({
      method: 'GET',
      url: '/api/items?userId=user-1&storageZone=fridge'
    });
    expect(listFridge.statusCode).toBe(200);
    expect(listFridge.json<PantryItemDTO[]>().map((i) => i.name)).toEqual(['Whole Milk']);

    // Get by ID
    const getById = await app.inject({
      method: 'GET',
      url: `/api/items/${milk.id}`
    });
    expect(getById.statusCode).toBe(200);
    expect(getById.json<PantryItemDTO>().name).toBe('Whole Milk');

    // Delete item
    const del = await app.inject({
      method: 'DELETE',
      url: `/api/items/${milk.id}`
    });
    expect(del.statusCode).toBe(204);

    const getMissing = await app.inject({
      method: 'GET',
      url: `/api/items/${milk.id}`
    });
    expect(getMissing.statusCode).toBe(404);
  });

  it('recalculates expiresAt when marked opened and never extends expiry when 1 day remains', async () => {
    const now = Date.now();

    // Case A: Milk with 10 days printed expiry -> drops to ~3 days on opening
    const res10d = await app.inject({
      method: 'POST',
      url: '/api/items',
      payload: {
        userId: 'user-1',
        name: 'Milk 10d',
        category: 'milk_dairy',
        storageZone: 'fridge',
        expiresAt: new Date(now + 10 * MS_PER_DAY).toISOString()
      }
    });
    const milk10d = res10d.json<PantryItemDTO>();

    const opened10d = await app.inject({
      method: 'PATCH',
      url: `/api/items/${milk10d.id}`,
      payload: { status: 'opened' }
    });
    expect(opened10d.statusCode).toBe(200);
    const updated10d = opened10d.json<PantryItemDTO>();
    expect(updated10d.status).toBe('opened');
    expect(updated10d.openedAt).not.toBeNull();
    const openedRemainingDays =
      (new Date(updated10d.expiresAt).getTime() - new Date(updated10d.openedAt!).getTime()) /
      MS_PER_DAY;
    expect(openedRemainingDays).toBeCloseTo(3, 2);

    // Case B: Milk with only 1 day remaining -> opening must NOT extend expiry to 3 days
    const printed1d = new Date(now + 1 * MS_PER_DAY).toISOString();
    const res1d = await app.inject({
      method: 'POST',
      url: '/api/items',
      payload: {
        userId: 'user-1',
        name: 'Milk 1d',
        category: 'milk_dairy',
        storageZone: 'fridge',
        expiresAt: printed1d
      }
    });
    const milk1d = res1d.json<PantryItemDTO>();

    const opened1d = await app.inject({
      method: 'PATCH',
      url: `/api/items/${milk1d.id}`,
      payload: { status: 'opened' }
    });
    expect(opened1d.statusCode).toBe(200);
    expect(opened1d.json<PantryItemDTO>().expiresAt).toBe(printed1d);

    // Case C: Marking consumed hides from default list unless includeConsumed=true
    const consumedRes = await app.inject({
      method: 'PATCH',
      url: `/api/items/${milk1d.id}`,
      payload: { status: 'consumed' }
    });
    expect(consumedRes.statusCode).toBe(200);
    const consumed = consumedRes.json<PantryItemDTO>();
    expect(consumed.status).toBe('consumed');
    expect(new Date(consumed.purgeAt).getTime()).toBe(
      new Date(consumed.expiresAt).getTime() + 7 * MS_PER_DAY
    );

    const defaultList = await app.inject({
      method: 'GET',
      url: '/api/items?userId=user-1'
    });
    expect(defaultList.json<PantryItemDTO[]>().some((i) => i.id === milk1d.id)).toBe(false);

    const withConsumed = await app.inject({
      method: 'GET',
      url: '/api/items?userId=user-1&includeConsumed=true'
    });
    expect(withConsumed.json<PantryItemDTO[]>().some((i) => i.id === milk1d.id)).toBe(true);
  });

  it('rejects invalid requests with 400 Zod validation errors', async () => {
    // Missing required userId query param
    const missingUser = await app.inject({
      method: 'GET',
      url: '/api/items'
    });
    expect(missingUser.statusCode).toBe(400);
    expect(missingUser.json().error).toBe('ValidationError');

    // Invalid storageZone query param
    const badZone = await app.inject({
      method: 'GET',
      url: '/api/items?userId=user-1&storageZone=garage'
    });
    expect(badZone.statusCode).toBe(400);

    // Invalid POST body (bad date, empty name, extra field)
    const badCreate = await app.inject({
      method: 'POST',
      url: '/api/items',
      payload: {
        userId: 'user-1',
        name: '',
        storageZone: 'fridge',
        expiresAt: 'invalid-date',
        unexpected: 123
      }
    });
    expect(badCreate.statusCode).toBe(400);
    expect(badCreate.json().error).toBe('ValidationError');

    // Invalid ObjectId in params
    const badObjectId = await app.inject({
      method: 'PATCH',
      url: '/api/items/not-a-valid-object-id',
      payload: { status: 'opened' }
    });
    expect(badObjectId.statusCode).toBe(400);

    // Empty PATCH body
    const emptyPatch = await app.inject({
      method: 'PATCH',
      url: '/api/items/65f1a2b3c4d5e6f708192a3b',
      payload: {}
    });
    expect(emptyPatch.statusCode).toBe(400);
  });

  it('handles OpenFoodFacts barcode lookup and graceful offline/not-found fallbacks', async () => {
    const foundRes = await app.inject({
      method: 'GET',
      url: '/api/barcode/3017620422003'
    });
    expect(foundRes.statusCode).toBe(200);
    expect(foundRes.json()).toEqual({
      found: true,
      source: 'openfoodfacts',
      offline: false,
      barcode: '3017620422003',
      product: {
        name: 'Whole Organic Milk',
        barcode: '3017620422003',
        category: 'milk_dairy',
        suggestedStorageZone: 'fridge',
        attributes: {
          brand: 'Horizon Organic',
          volume: '1 L'
        },
        imageUrl: null
      }
    });

    const notFoundRes = await app.inject({
      method: 'GET',
      url: '/api/barcode/9999999999999'
    });
    expect(notFoundRes.statusCode).toBe(200);
    expect(notFoundRes.json()).toEqual({
      found: false,
      source: 'fallback',
      offline: false,
      barcode: '9999999999999',
      product: null
    });

    const offlineRes = await app.inject({
      method: 'GET',
      url: '/api/barcode/1111222233334'
    });
    expect(offlineRes.statusCode).toBe(200);
    expect(offlineRes.json()).toEqual({
      found: false,
      source: 'fallback',
      offline: true,
      barcode: '1111222233334',
      product: null
    });

    const badBarcode = await app.inject({
      method: 'GET',
      url: '/api/barcode/12'
    });
    expect(badBarcode.statusCode).toBe(400);
  });
});
