import type {
  ItemStatus,
  PantryAttributes,
  PantryCategory,
  ParsedCreatePantryItemInput,
  ParsedUpdatePantryItemInput,
  StorageZone,
  UrgencyLevel
} from './schemas.js';

export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;
export const PURGE_AFTER_DAYS = 7;
export const EXPIRING_SOON_HOURS = 48;

export interface CategoryPreset {
  readonly id: PantryCategory;
  readonly label: string;
  readonly defaultStorageZone: StorageZone;
  readonly defaultSealedShelfLifeDays: number;
  readonly openedShelfLifeDays: number;
}

export const CATEGORY_PRESETS: Record<PantryCategory, CategoryPreset> = {
  milk_dairy: {
    id: 'milk_dairy',
    label: 'Milk & Dairy',
    defaultStorageZone: 'fridge',
    defaultSealedShelfLifeDays: 10,
    openedShelfLifeDays: 3
  },
  meat_poultry: {
    id: 'meat_poultry',
    label: 'Meat & Poultry',
    defaultStorageZone: 'fridge',
    defaultSealedShelfLifeDays: 5,
    openedShelfLifeDays: 2
  },
  seafood: {
    id: 'seafood',
    label: 'Seafood',
    defaultStorageZone: 'fridge',
    defaultSealedShelfLifeDays: 3,
    openedShelfLifeDays: 1
  },
  produce: {
    id: 'produce',
    label: 'Fresh Produce',
    defaultStorageZone: 'fridge',
    defaultSealedShelfLifeDays: 7,
    openedShelfLifeDays: 3
  },
  eggs: {
    id: 'eggs',
    label: 'Eggs',
    defaultStorageZone: 'fridge',
    defaultSealedShelfLifeDays: 21,
    openedShelfLifeDays: 21
  },
  bread_bakery: {
    id: 'bread_bakery',
    label: 'Bread & Bakery',
    defaultStorageZone: 'pantry',
    defaultSealedShelfLifeDays: 7,
    openedShelfLifeDays: 4
  },
  sauces_condiments: {
    id: 'sauces_condiments',
    label: 'Sauces & Condiments',
    defaultStorageZone: 'fridge',
    defaultSealedShelfLifeDays: 180,
    openedShelfLifeDays: 30
  },
  beverages: {
    id: 'beverages',
    label: 'Beverages & Juice',
    defaultStorageZone: 'fridge',
    defaultSealedShelfLifeDays: 30,
    openedShelfLifeDays: 5
  },
  frozen_meals: {
    id: 'frozen_meals',
    label: 'Frozen Foods',
    defaultStorageZone: 'freezer',
    defaultSealedShelfLifeDays: 90,
    openedShelfLifeDays: 30
  },
  pantry_dry: {
    id: 'pantry_dry',
    label: 'Dry Goods & Grains',
    defaultStorageZone: 'pantry',
    defaultSealedShelfLifeDays: 365,
    openedShelfLifeDays: 90
  },
  leftovers: {
    id: 'leftovers',
    label: 'Prepared Leftovers',
    defaultStorageZone: 'fridge',
    defaultSealedShelfLifeDays: 4,
    openedShelfLifeDays: 2
  },
  other: {
    id: 'other',
    label: 'Other Groceries',
    defaultStorageZone: 'pantry',
    defaultSealedShelfLifeDays: 14,
    openedShelfLifeDays: 5
  }
};

export const CATEGORY_LIST: readonly CategoryPreset[] = Object.values(CATEGORY_PRESETS);

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

export function computePurgeAt(expiresAt: Date): Date {
  return addDays(expiresAt, PURGE_AFTER_DAYS);
}

export function calculateDefaultExpiry(
  category: PantryCategory,
  from: Date = new Date()
): Date {
  const preset = CATEGORY_PRESETS[category];
  return addDays(from, preset.defaultSealedShelfLifeDays);
}

export function calculateOpenedExpiry(params: {
  currentExpiresAt: Date;
  openedAt: Date;
  category: PantryCategory;
}): Date {
  const preset = CATEGORY_PRESETS[params.category];
  const openedWindowExpiry = addDays(params.openedAt, preset.openedShelfLifeDays);
  // Opening an item can only shorten remaining shelf life; it must never extend printed expiry.
  return openedWindowExpiry.getTime() < params.currentExpiresAt.getTime()
    ? openedWindowExpiry
    : new Date(params.currentExpiresAt.getTime());
}

export interface PreparedPantryCreateData {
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
}

export function applyCreateDefaults(
  input: ParsedCreatePantryItemInput,
  now: Date = new Date()
): PreparedPantryCreateData {
  let openedAt: Date | null = null;
  let expiresAt = new Date(input.expiresAt.getTime());

  if (input.status === 'opened') {
    openedAt = input.openedAt ? new Date(input.openedAt.getTime()) : new Date(now.getTime());
    expiresAt = calculateOpenedExpiry({
      currentExpiresAt: expiresAt,
      openedAt,
      category: input.category
    });
  }

  return {
    userId: input.userId,
    name: input.name,
    category: input.category,
    barcode: input.barcode ?? null,
    storageZone: input.storageZone,
    status: input.status,
    openedAt,
    expiresAt,
    purgeAt: computePurgeAt(expiresAt),
    attributes: { ...input.attributes }
  };
}

export interface ExistingPantryState {
  category: PantryCategory;
  status: ItemStatus;
  openedAt: Date | null;
  expiresAt: Date;
  purgeAt: Date;
}

export interface PantryUpdatePayload {
  name?: string;
  category?: PantryCategory;
  barcode?: string | null;
  storageZone?: StorageZone;
  status?: ItemStatus;
  openedAt?: Date | null;
  expiresAt?: Date;
  purgeAt?: Date;
  attributes?: PantryAttributes;
}

export function applyItemUpdate(
  existing: ExistingPantryState,
  patch: ParsedUpdatePantryItemInput,
  now: Date = new Date()
): PantryUpdatePayload {
  const nextCategory = patch.category ?? existing.category;
  const nextStatus = patch.status ?? existing.status;
  let nextExpiresAt = patch.expiresAt
    ? new Date(patch.expiresAt.getTime())
    : new Date(existing.expiresAt.getTime());
  let nextOpenedAt =
    patch.openedAt !== undefined ? patch.openedAt : existing.openedAt;

  const transitioningToOpened =
    nextStatus === 'opened' && existing.status !== 'opened';

  if (transitioningToOpened) {
    nextOpenedAt = patch.openedAt
      ? new Date(patch.openedAt.getTime())
      : new Date(now.getTime());
    nextExpiresAt = calculateOpenedExpiry({
      currentExpiresAt: nextExpiresAt,
      openedAt: nextOpenedAt,
      category: nextCategory
    });
  } else if (nextStatus === 'sealed') {
    nextOpenedAt = null;
  }

  const update: PantryUpdatePayload = {};
  if (patch.name !== undefined) update.name = patch.name;
  if (patch.category !== undefined) update.category = patch.category;
  if (patch.barcode !== undefined) update.barcode = patch.barcode;
  if (patch.storageZone !== undefined) update.storageZone = patch.storageZone;
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.attributes !== undefined) update.attributes = { ...patch.attributes };

  if (transitioningToOpened || patch.openedAt !== undefined || nextStatus === 'sealed') {
    update.openedAt = nextOpenedAt;
  }

  if (
    transitioningToOpened ||
    patch.expiresAt !== undefined ||
    nextStatus === 'consumed'
  ) {
    update.expiresAt = nextExpiresAt;
    update.purgeAt = computePurgeAt(nextExpiresAt);
  }

  return update;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

export function getExpiryUrgency(
  expiresAt: Date | string,
  now: Date = new Date()
): UrgencyLevel {
  const diffMs = toDate(expiresAt).getTime() - now.getTime();
  if (diffMs <= 0) {
    return 'expired';
  }
  if (diffMs <= EXPIRING_SOON_HOURS * MS_PER_HOUR) {
    return 'expiring_soon';
  }
  return 'fresh';
}

export function getUrgencyLabel(
  urgency: UrgencyLevel
): 'Expired' | 'Expiring in 48h' | 'Fresh' {
  switch (urgency) {
    case 'expired':
      return 'Expired';
    case 'expiring_soon':
      return 'Expiring in 48h';
    case 'fresh':
      return 'Fresh';
  }
}

export function formatCountdown(
  expiresAt: Date | string,
  now: Date = new Date()
): string {
  const diffMs = toDate(expiresAt).getTime() - now.getTime();
  if (diffMs <= 0) {
    const overdueDays = Math.floor(Math.abs(diffMs) / MS_PER_DAY);
    return overdueDays === 0 ? 'Expired today' : `Expired ${overdueDays}d ago`;
  }

  const hoursLeft = Math.ceil(diffMs / MS_PER_HOUR);
  if (hoursLeft <= EXPIRING_SOON_HOURS) {
    return `${hoursLeft}h left`;
  }

  const daysLeft = Math.ceil(diffMs / MS_PER_DAY);
  return `${daysLeft}d left`;
}
