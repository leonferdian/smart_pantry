<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { CreatePantryItemInput } from '@smart-pantry/shared/schemas';
import { useOnlineStatus } from '../composables/useOnlineStatus';
import { usePantryStore } from '../stores/pantryStore';
import AppHeader from '../components/AppHeader.vue';
import FilterBar from '../components/FilterBar.vue';
import PantryItemCard from '../components/PantryItemCard.vue';
import QuickAddModal from '../components/QuickAddModal.vue';
import SummaryStats from '../components/SummaryStats.vue';

const store = usePantryStore();
const { isOnline } = useOnlineStatus();
const isAddModalOpen = ref(false);

onMounted(() => {
  void store.fetchItems();
});

async function handleCreateItem(
  payload: Omit<CreatePantryItemInput, 'userId'>
): Promise<void> {
  await store.addItem(payload);
  isAddModalOpen.value = false;
}
</script>

<template>
  <div class="min-h-screen bg-slate-50">
    <AppHeader
      :is-online="isOnline"
      :using-cached-data="store.usingCachedData"
      @open-add="isAddModalOpen = true"
    />

    <main class="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <div
        v-if="store.error"
        class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        role="alert"
      >
        {{ store.error }}
      </div>

      <SummaryStats
        :total-active="store.stats.totalActive"
        :expired="store.stats.expired"
        :expiring-soon="store.stats.expiringSoon"
        :fresh="store.stats.fresh"
        :selected-urgency="store.selectedUrgency"
        @select-urgency="store.selectedUrgency = $event"
      />

      <FilterBar
        v-model:selected-zone="store.selectedZone"
        v-model:selected-urgency="store.selectedUrgency"
        v-model:show-consumed="store.showConsumed"
        v-model:search-query="store.searchQuery"
        :zone-counts="store.stats.byZone"
        :total-active="store.stats.totalActive"
      />

      <div v-if="store.loading" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="n in 3"
          :key="n"
          class="h-48 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
        />
      </div>

      <div
        v-else-if="store.filteredItems.length === 0"
        data-testid="empty-pantry-state"
        class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"
      >
        <p class="text-base font-semibold text-slate-800">
          No pantry items match your current filters
        </p>
        <p class="mt-1 text-sm text-slate-500">
          Add groceries with category presets or barcode lookup to track expiry dates automatically.
        </p>
        <button
          type="button"
          class="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          @click="isAddModalOpen = true"
        >
          + Add First Item
        </button>
      </div>

      <section
        v-else
        aria-label="Pantry inventory"
        class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <PantryItemCard
          v-for="item in store.filteredItems"
          :key="item.id"
          :item="item"
          :busy="store.mutating"
          @mark-opened="store.markOpened"
          @mark-consumed="store.markConsumed"
          @delete="store.deleteItem"
        />
      </section>
    </main>

    <QuickAddModal
      :open="isAddModalOpen"
      :user-id="store.userId"
      :submitting="store.mutating"
      @close="isAddModalOpen = false"
      @submit="handleCreateItem"
    />
  </div>
</template>
