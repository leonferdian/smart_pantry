import { z } from 'zod';

export const PANTRY_CATEGORIES = [
  'milk_dairy',
  'meat_poultry',
  'seafood',
  'produce',
  'eggs',
  'bread_bakery',
  'sauces_condiments',
  'beverages',
  'frozen_meals',
  'pantry_dry',
  'leftovers',
  'other'
] as const;

export const STORAGE_ZONES = ['fridge', 'freezer', 'pantry'] as const;
export const ITEM_STATUSES = ['sealed', 'opened', 'consumed'] as const;
export const URGENCY_LEVELS = ['expired', 'expiring_soon', 'fresh'] as const;

export const storageZoneSchema = z.enum(STORAGE_ZONES);
export const itemStatusSchema = z.enum(ITEM_STATUSES);
export const pantryCategorySchema = z.enum(PANTRY_CATEGORIES);
export const urgencySchema = z.enum(URGENCY_LEVELS);

export const isoDateSchema = z.preprocess((value) => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? value : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return value;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return value;
}, z.date({ invalid_type_error: 'Expected a valid ISO date string or Date' }));

export const attributesSchema = z.record(
  z.string().trim().min(1, 'Attribute key cannot be empty').max(64),
  z.union([z.string().max(200), z.number().finite()])
);

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid MongoDB ObjectId');

export const barcodeSchema = z
  .string()
  .trim()
  .min(4, 'Barcode must be at least 4 characters')
  .max(32, 'Barcode must be at most 32 characters')
  .regex(/^[0-9A-Za-z-]+$/, 'Barcode may only contain digits, letters, and hyphens');

export const createPantryItemSchema = z
  .object({
    userId: z.string().trim().min(1, 'userId is required').max(128),
    name: z.string().trim().min(1, 'Item name is required').max(120),
    category: pantryCategorySchema.default('other'),
    barcode: barcodeSchema.nullable().optional().default(null),
    storageZone: storageZoneSchema,
    status: itemStatusSchema.optional().default('sealed'),
    openedAt: isoDateSchema.nullable().optional().default(null),
    expiresAt: isoDateSchema,
    attributes: attributesSchema.optional().default({})
  })
  .strict();

export const updatePantryItemSchema = z
  .object({
    name: z.string().trim().min(1, 'Item name cannot be empty').max(120).optional(),
    category: pantryCategorySchema.optional(),
    barcode: barcodeSchema.nullable().optional(),
    storageZone: storageZoneSchema.optional(),
    status: itemStatusSchema.optional(),
    openedAt: isoDateSchema.nullable().optional(),
    expiresAt: isoDateSchema.optional(),
    attributes: attributesSchema.optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  });

export const listPantryItemsQuerySchema = z
  .object({
    userId: z.string().trim().min(1, 'userId query parameter is required').max(128),
    storageZone: storageZoneSchema.optional(),
    status: itemStatusSchema.optional(),
    includeConsumed: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true')
  })
  .strict();

export const itemIdParamsSchema = z
  .object({
    id: objectIdSchema
  })
  .strict();

export const itemUserQuerySchema = z
  .object({
    userId: z.string().trim().min(1).max(128).optional()
  })
  .strict();

export const barcodeParamsSchema = z
  .object({
    code: barcodeSchema
  })
  .strict();

export const pantryItemDtoSchema = z.object({
  id: objectIdSchema,
  userId: z.string(),
  name: z.string(),
  category: pantryCategorySchema,
  barcode: z.string().nullable(),
  storageZone: storageZoneSchema,
  status: itemStatusSchema,
  openedAt: z.string().nullable(),
  expiresAt: z.string(),
  purgeAt: z.string(),
  attributes: attributesSchema,
  createdAt: z.string(),
  updatedAt: z.string()
});

export const barcodeProductSchema = z.object({
  name: z.string(),
  barcode: z.string(),
  category: pantryCategorySchema,
  suggestedStorageZone: storageZoneSchema,
  attributes: attributesSchema,
  imageUrl: z.string().nullable()
});

export const barcodeLookupResponseSchema = z.object({
  found: z.boolean(),
  source: z.enum(['openfoodfacts', 'fallback']),
  offline: z.boolean(),
  barcode: z.string(),
  product: barcodeProductSchema.nullable()
});

export type StorageZone = z.infer<typeof storageZoneSchema>;
export type ItemStatus = z.infer<typeof itemStatusSchema>;
export type PantryCategory = z.infer<typeof pantryCategorySchema>;
export type UrgencyLevel = z.infer<typeof urgencySchema>;
export type PantryAttributes = z.infer<typeof attributesSchema>;
export type CreatePantryItemInput = z.input<typeof createPantryItemSchema>;
export type ParsedCreatePantryItemInput = z.output<typeof createPantryItemSchema>;
export type UpdatePantryItemInput = z.input<typeof updatePantryItemSchema>;
export type ParsedUpdatePantryItemInput = z.output<typeof updatePantryItemSchema>;
export type ListPantryItemsQuery = z.output<typeof listPantryItemsQuerySchema>;
export type PantryItemDTO = z.infer<typeof pantryItemDtoSchema>;
export type BarcodeProduct = z.infer<typeof barcodeProductSchema>;
export type BarcodeLookupResponse = z.infer<typeof barcodeLookupResponseSchema>;
