import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { MS_PER_DAY } from '@smart-pantry/shared/domain';
import type { PantryItemDTO } from '@smart-pantry/shared/schemas';
import { usePantryStore } from '../pantryStore';

function makeItem(overrides: Partial<PantryItemDTO> = {}): PantryItemDTO {
  const now = Date.now();
  const expiresAt = overrides.expiresAt ?? new Date(now + 5 * MS_PER_DAY).toISOString();
  const purgeAt =
    overrides.purgeAt ??
    new Date(new Date(expiresAt).getTime() + 7 * MS_PER_DAY).toISOString();

  return {
    id: overrides.id ?? '65f1a2b3c4d5e6f708192a3b',
    userId: 'household-demo',
    name: 'Whole Milk',
    category: 'milk_dairy',
    barcode: null,
    storageZone: 'fridge',
    status: 'sealed',
    openedAt: null,
    expiresAt,
    purgeAt,
    attributes: {},
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    ...overrides
  };
}

describe('usePantryStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('fetches items, computes stats, and filters by storage zone and urgency', async () => {
    const now = Date.now();
    const mockItems: PantryItemDTO[] = [
      makeItem({
        id: '65f1a2b3c4d5e6f708192a01',
        name: 'Expired Yogurt',
        storageZone: 'fridge',
        expiresAt: new Date(now - 2 * 3_600_000).toISOString()
      }),
      makeItem({
        id: '65f1a2b3c4d5e6f708192a02',
        name: 'Chicken Breast',
        category: 'meat_poultry',
        storageZone: 'fridge',
        expiresAt: new Date(now + 24 * 3_600_000).toISOString()
      }),
      makeItem({
        id: '65f1a2b3c4d5e6f708192a03',
        name: 'Frozen Berries',
        category: 'frozen_meals',
        storageZone: 'freezer',
        expiresAt: new Date(now + 40 * MS_PER_DAY).toISOString()
      }),
      makeItem({
        id: '65f1a2b3c4d5e6f708192a04',
        name: 'Old Rice',
        category: 'pantry_dry',
        storageZone: 'pantry',
        status: 'consumed',
        expiresAt: new Date(now + 100 * MS_PER_DAY).toISOString()
      })
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(mockItems), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
    );

    const store = usePantryStore();
    await store.fetchItems();

    expect(store.stats).toEqual({
      totalActive: 3,
      expired: 1,
      expiringSoon: 1,
      fresh: 1,
      byZone: {
        fridge: 2,
        freezer: 1,
        pantry: 0
      }
    });

    // Consumed hidden by default
    expect(store.filteredItems.map((i) => i.name)).toEqual([
      'Expired Yogurt',
      'Chicken Breast',
      'Frozen Berries'
    ]);

    store.selectedZone = 'freezer';
    expect(store.filteredItems.map((i) => i.name)).toEqual(['Frozen Berries']);

    store.selectedZone = 'all';
    store.selectedUrgency = 'expiring_soon';
    expect(store.filteredItems.map((i) => i.name)).toEqual(['Chicken Breast']);

    store.selectedUrgency = 'all';
    store.showConsumed = true;
    expect(store.filteredItems).toHaveLength(4);
  });

  it('updates item state in store when markOpened succeeds', async () => {
    const now = Date.now();
    const initial = makeItem({
      id: '65f1a2b3c4d5e6f708192a11',
      expiresAt: new Date(now + 10 * MS_PER_DAY).toISOString()
    });
    const opened: PantryItemDTO = {
      ...initial,
      status: 'opened',
      openedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 3 * MS_PER_DAY).toISOString()
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([initial]), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(opened), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const store = usePantryStore();
    await store.fetchItems();
    await store.markOpened(initial.id);

    expect(store.items[0]?.status).toBe('opened');
    expect(store.items[0]?.expiresAt).toBe(opened.expiresAt);
  });
});
