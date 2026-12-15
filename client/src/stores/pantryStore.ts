import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { getExpiryUrgency } from '@smart-pantry/shared/domain';
import type {
  CreatePantryItemInput,
  PantryItemDTO,
  StorageZone,
  UpdatePantryItemInput,
  UrgencyLevel
} from '@smart-pantry/shared/schemas';
import { pantryApi } from '../services/api';

const DEFAULT_HOUSEHOLD_ID = 'household-demo';

function cacheKey(userId: string): string {
  return `smart_pantry_cache_${userId}`;
}

function readCachedItems(userId: string): PantryItemDTO[] {
  try {
    const raw = localStorage.getItem(cacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PantryItemDTO[]) : [];
  } catch {
    return [];
  }
}

function writeCachedItems(userId: string, items: PantryItemDTO[]): void {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export const usePantryStore = defineStore('pantry', () => {
  const userId = ref<string>(DEFAULT_HOUSEHOLD_ID);
  const items = ref<PantryItemDTO[]>([]);
  const loading = ref(false);
  const mutating = ref(false);
  const usingCachedData = ref(false);
  const error = ref<string | null>(null);

  const selectedZone = ref<'all' | StorageZone>('all');
  const selectedUrgency = ref<'all' | UrgencyLevel>('all');
  const showConsumed = ref(false);
  const searchQuery = ref('');

  const sortedItems = computed(() =>
    [...items.value].sort(
      (a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime()
    )
  );

  const activeItems = computed(() =>
    sortedItems.value.filter((item) => item.status !== 'consumed')
  );

  const filteredItems = computed(() => {
    const q = searchQuery.value.trim().toLowerCase();
    return sortedItems.value.filter((item) => {
      if (!showConsumed.value && item.status === 'consumed') {
        return false;
      }
      if (selectedZone.value !== 'all' && item.storageZone !== selectedZone.value) {
        return false;
      }
      if (selectedUrgency.value !== 'all') {
        if (getExpiryUrgency(item.expiresAt) !== selectedUrgency.value) {
          return false;
        }
      }
      if (q) {
        const brand = String(item.attributes.brand ?? '').toLowerCase();
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesBrand = brand.includes(q);
        const matchesBarcode = (item.barcode ?? '').toLowerCase().includes(q);
        if (!matchesName && !matchesBrand && !matchesBarcode) {
          return false;
        }
      }
      return true;
    });
  });

  const stats = computed(() => {
    let expired = 0;
    let expiringSoon = 0;
    let fresh = 0;
    const byZone: Record<StorageZone, number> = {
      fridge: 0,
      freezer: 0,
      pantry: 0
    };

    for (const item of activeItems.value) {
      byZone[item.storageZone] += 1;
      const urgency = getExpiryUrgency(item.expiresAt);
      if (urgency === 'expired') expired += 1;
      else if (urgency === 'expiring_soon') expiringSoon += 1;
      else fresh += 1;
    }

    return {
      totalActive: activeItems.value.length,
      expired,
      expiringSoon,
      fresh,
      byZone
    };
  });

  async function fetchItems(): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
      const fetched = await pantryApi.listItems({
        userId: userId.value,
        includeConsumed: true
      });
      items.value = fetched;
      usingCachedData.value = false;
      writeCachedItems(userId.value, fetched);
    } catch (err) {
      const cached = readCachedItems(userId.value);
      if (cached.length > 0) {
        items.value = cached;
        usingCachedData.value = true;
        error.value = 'Showing cached pantry items while offline.';
      } else {
        error.value =
          err instanceof Error ? err.message : 'Unable to load pantry items';
      }
    } finally {
      loading.value = false;
    }
  }

  async function addItem(
    payload: Omit<CreatePantryItemInput, 'userId'>
  ): Promise<PantryItemDTO> {
    mutating.value = true;
    error.value = null;
    try {
      const created = await pantryApi.createItem({
        ...payload,
        userId: userId.value
      });
      items.value = [...items.value, created];
      writeCachedItems(userId.value, items.value);
      return created;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to create item';
      throw err;
    } finally {
      mutating.value = false;
    }
  }

  async function updateItem(
    id: string,
    patch: UpdatePantryItemInput
  ): Promise<PantryItemDTO> {
    mutating.value = true;
    error.value = null;
    try {
      const updated = await pantryApi.updateItem(id, patch, userId.value);
      items.value = items.value.map((item) => (item.id === id ? updated : item));
      writeCachedItems(userId.value, items.value);
      return updated;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to update item';
      throw err;
    } finally {
      mutating.value = false;
    }
  }

  async function markOpened(id: string): Promise<PantryItemDTO> {
    return updateItem(id, { status: 'opened' });
  }

  async function markConsumed(id: string): Promise<PantryItemDTO> {
    return updateItem(id, { status: 'consumed' });
  }

  async function deleteItem(id: string): Promise<void> {
    mutating.value = true;
    error.value = null;
    try {
      await pantryApi.deleteItem(id, userId.value);
      items.value = items.value.filter((item) => item.id !== id);
      writeCachedItems(userId.value, items.value);
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to delete item';
      throw err;
    } finally {
      mutating.value = false;
    }
  }

  return {
    userId,
    items,
    loading,
    mutating,
    usingCachedData,
    error,
    selectedZone,
    selectedUrgency,
    showConsumed,
    searchQuery,
    sortedItems,
    activeItems,
    filteredItems,
    stats,
    fetchItems,
    addItem,
    updateItem,
    markOpened,
    markConsumed,
    deleteItem
  };
});
