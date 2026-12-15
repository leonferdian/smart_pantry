import { describe, expect, it } from 'vitest';
import {
  CATEGORY_PRESETS,
  MS_PER_DAY,
  MS_PER_HOUR,
  applyCreateDefaults,
  applyItemUpdate,
  calculateDefaultExpiry,
  calculateOpenedExpiry,
  computePurgeAt,
  formatCountdown,
  getExpiryUrgency,
  getUrgencyLabel
} from '../domain.js';
import { createPantryItemSchema, updatePantryItemSchema } from '../schemas.js';

describe('domain shelf-life & state transition rules', () => {
  const baseNow = new Date('2026-06-01T12:00:00.000Z');

  it('calculates default sealed shelf life per category preset', () => {
    const milkExpiry = calculateDefaultExpiry('milk_dairy', baseNow);
    expect(milkExpiry.toISOString()).toBe(
      new Date(baseNow.getTime() + CATEGORY_PRESETS.milk_dairy.defaultSealedShelfLifeDays * MS_PER_DAY).toISOString()
    );

    const frozenExpiry = calculateDefaultExpiry('frozen_meals', baseNow);
    expect(frozenExpiry.toISOString()).toBe(
      new Date(baseNow.getTime() + 90 * MS_PER_DAY).toISOString()
    );
  });

  it('shortens expiry to 3 days when milk with 10 days remaining is opened', () => {
    const printedExpiry = new Date(baseNow.getTime() + 10 * MS_PER_DAY);
    const updatedExpiry = calculateOpenedExpiry({
      currentExpiresAt: printedExpiry,
      openedAt: baseNow,
      category: 'milk_dairy'
    });

    expect(updatedExpiry.toISOString()).toBe(
      new Date(baseNow.getTime() + 3 * MS_PER_DAY).toISOString()
    );
  });

  it('never extends expiry when opening an item 1 day before printed expiry', () => {
    const printedExpiry = new Date(baseNow.getTime() + 1 * MS_PER_DAY);
    const updatedExpiry = calculateOpenedExpiry({
      currentExpiresAt: printedExpiry,
      openedAt: baseNow,
      category: 'milk_dairy' // opened shelf life is 3 days
    });

    expect(updatedExpiry.getTime()).toBe(printedExpiry.getTime());
  });

  it('never extends expiry when opening an already expired item', () => {
    const expiredAt = new Date(baseNow.getTime() - 2 * MS_PER_DAY);
    const updatedExpiry = calculateOpenedExpiry({
      currentExpiresAt: expiredAt,
      openedAt: baseNow,
      category: 'sauces_condiments' // opened shelf life is 30 days
    });

    expect(updatedExpiry.getTime()).toBe(expiredAt.getTime());
  });

  it('computes purgeAt as expiresAt + 7 days', () => {
    const expiresAt = new Date('2026-06-10T00:00:00.000Z');
    const purgeAt = computePurgeAt(expiresAt);
    expect(purgeAt.toISOString()).toBe('2026-06-17T00:00:00.000Z');
  });

  it('applies create defaults when item is created sealed vs already opened', () => {
    const sealedInput = createPantryItemSchema.parse({
      userId: 'household-1',
      name: 'Organic Milk',
      category: 'milk_dairy',
      storageZone: 'fridge',
      expiresAt: '2026-06-11T12:00:00.000Z'
    });
    const preparedSealed = applyCreateDefaults(sealedInput, baseNow);
    expect(preparedSealed.openedAt).toBeNull();
    expect(preparedSealed.expiresAt.toISOString()).toBe('2026-06-11T12:00:00.000Z');
    expect(preparedSealed.purgeAt.toISOString()).toBe('2026-06-18T12:00:00.000Z');

    const openedInput = createPantryItemSchema.parse({
      userId: 'household-1',
      name: 'Organic Milk',
      category: 'milk_dairy',
      storageZone: 'fridge',
      status: 'opened',
      expiresAt: '2026-06-11T12:00:00.000Z'
    });
    const preparedOpened = applyCreateDefaults(openedInput, baseNow);
    expect(preparedOpened.openedAt?.toISOString()).toBe(baseNow.toISOString());
    expect(preparedOpened.expiresAt.toISOString()).toBe('2026-06-04T12:00:00.000Z');
    expect(preparedOpened.purgeAt.toISOString()).toBe('2026-06-11T12:00:00.000Z');
  });

  it('recalculates expiresAt and purgeAt on sealed -> opened transition', () => {
    const existing = {
      category: 'meat_poultry' as const,
      status: 'sealed' as const,
      openedAt: null,
      expiresAt: new Date(baseNow.getTime() + 5 * MS_PER_DAY),
      purgeAt: new Date(baseNow.getTime() + 12 * MS_PER_DAY)
    };
    const patch = updatePantryItemSchema.parse({ status: 'opened' });
    const update = applyItemUpdate(existing, patch, baseNow);

    expect(update.status).toBe('opened');
    expect(update.openedAt?.toISOString()).toBe(baseNow.toISOString());
    // meat_poultry opened shelf life is 2 days (48h)
    expect(update.expiresAt?.toISOString()).toBe(
      new Date(baseNow.getTime() + 2 * MS_PER_DAY).toISOString()
    );
    expect(update.purgeAt?.toISOString()).toBe(
      new Date(baseNow.getTime() + 9 * MS_PER_DAY).toISOString()
    );
  });

  it('does not recalculate or extend expiresAt when updating name of already-opened item', () => {
    const existing = {
      category: 'milk_dairy' as const,
      status: 'opened' as const,
      openedAt: new Date(baseNow.getTime() - 1 * MS_PER_DAY),
      expiresAt: new Date(baseNow.getTime() + 2 * MS_PER_DAY),
      purgeAt: new Date(baseNow.getTime() + 9 * MS_PER_DAY)
    };
    const patch = updatePantryItemSchema.parse({ name: 'Almond Milk', status: 'opened' });
    const update = applyItemUpdate(existing, patch, baseNow);

    expect(update.name).toBe('Almond Milk');
    expect(update.expiresAt).toBeUndefined();
    expect(update.openedAt).toBeUndefined();
  });

  it('sets purgeAt to expiresAt + 7 days when marked consumed and clears openedAt when reverted to sealed', () => {
    const existing = {
      category: 'milk_dairy' as const,
      status: 'opened' as const,
      openedAt: baseNow,
      expiresAt: new Date('2026-06-04T12:00:00.000Z'),
      purgeAt: new Date('2026-06-11T12:00:00.000Z')
    };

    const consumedPatch = updatePantryItemSchema.parse({ status: 'consumed' });
    const consumedUpdate = applyItemUpdate(existing, consumedPatch, baseNow);
    expect(consumedUpdate.status).toBe('consumed');
    expect(consumedUpdate.purgeAt?.toISOString()).toBe('2026-06-11T12:00:00.000Z');

    const sealedPatch = updatePantryItemSchema.parse({ status: 'sealed' });
    const sealedUpdate = applyItemUpdate(existing, sealedPatch, baseNow);
    expect(sealedUpdate.status).toBe('sealed');
    expect(sealedUpdate.openedAt).toBeNull();
  });

  it('computes urgency levels, labels, and countdown strings accurately at boundaries', () => {
    const expired = new Date(baseNow.getTime() - 1000);
    const exactlyNow = new Date(baseNow.getTime());
    const at48h = new Date(baseNow.getTime() + 48 * MS_PER_HOUR);
    const over48h = new Date(baseNow.getTime() + 49 * MS_PER_HOUR);

    expect(getExpiryUrgency(expired, baseNow)).toBe('expired');
    expect(getUrgencyLabel('expired')).toBe('Expired');
    expect(formatCountdown(expired, baseNow)).toBe('Expired today');
    expect(formatCountdown(new Date(baseNow.getTime() - 2 * MS_PER_DAY), baseNow)).toBe(
      'Expired 2d ago'
    );

    expect(getExpiryUrgency(exactlyNow, baseNow)).toBe('expired');
    expect(getExpiryUrgency(at48h, baseNow)).toBe('expiring_soon');
    expect(getUrgencyLabel('expiring_soon')).toBe('Expiring in 48h');
    expect(formatCountdown(at48h, baseNow)).toBe('48h left');

    expect(getExpiryUrgency(over48h, baseNow)).toBe('fresh');
    expect(getUrgencyLabel('fresh')).toBe('Fresh');
    expect(formatCountdown(over48h, baseNow)).toBe('3d left');
  });
});
