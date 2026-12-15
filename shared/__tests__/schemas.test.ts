import { describe, expect, it } from 'vitest';
import {
  barcodeParamsSchema,
  createPantryItemSchema,
  itemIdParamsSchema,
  listPantryItemsQuerySchema,
  updatePantryItemSchema
} from '../schemas.js';

describe('shared Zod schemas', () => {
  it('accepts a valid create payload with polymorphic attributes', () => {
    const parsed = createPantryItemSchema.parse({
      userId: 'demo-household',
      name: 'Greek Yogurt',
      category: 'milk_dairy',
      barcode: '012345678905',
      storageZone: 'fridge',
      expiresAt: '2026-06-20T12:00:00.000Z',
      attributes: {
        brand: 'Chobani',
        weightGrams: 500,
        volume: '500g'
      }
    });

    expect(parsed.status).toBe('sealed');
    expect(parsed.expiresAt).toBeInstanceOf(Date);
    expect(parsed.attributes.weightGrams).toBe(500);
  });

  it('rejects invalid dates such as booleans, empty strings, and malformed text', () => {
    for (const badDate of [true, false, '', '   ', 'not-a-date', null, 12345]) {
      const result = createPantryItemSchema.safeParse({
        userId: 'demo-household',
        name: 'Milk',
        storageZone: 'fridge',
        expiresAt: badDate
      });
      expect(result.success).toBe(false);
    }
  });

  it('rejects unknown fields due to strict() and rejects empty updates', () => {
    const unknownCreate = createPantryItemSchema.safeParse({
      userId: 'demo-household',
      name: 'Milk',
      storageZone: 'fridge',
      expiresAt: '2026-06-20T12:00:00.000Z',
      extraMaliciousField: 'boom'
    });
    expect(unknownCreate.success).toBe(false);

    const emptyUpdate = updatePantryItemSchema.safeParse({});
    expect(emptyUpdate.success).toBe(false);
  });

  it('validates ObjectId params, barcode params, and list query params', () => {
    expect(
      itemIdParamsSchema.safeParse({ id: '65f1a2b3c4d5e6f708192a3b' }).success
    ).toBe(true);
    expect(itemIdParamsSchema.safeParse({ id: 'bad-id' }).success).toBe(false);

    expect(barcodeParamsSchema.safeParse({ code: '3017620422003' }).success).toBe(true);
    expect(barcodeParamsSchema.safeParse({ code: '12' }).success).toBe(false);

    const listQuery = listPantryItemsQuerySchema.parse({
      userId: 'demo-household',
      storageZone: 'freezer',
      includeConsumed: 'true'
    });
    expect(listQuery.includeConsumed).toBe(true);
    expect(listQuery.storageZone).toBe('freezer');
  });
});
