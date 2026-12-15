<script setup lang="ts">
import type { StorageZone, UrgencyLevel } from '@smart-pantry/shared/schemas';

defineProps<{
  selectedZone: 'all' | StorageZone;
  selectedUrgency: 'all' | UrgencyLevel;
  showConsumed: boolean;
  searchQuery: string;
  zoneCounts: Record<StorageZone, number>;
  totalActive: number;
}>();

defineEmits<{
  'update:selectedZone': [zone: 'all' | StorageZone];
  'update:selectedUrgency': [urgency: 'all' | UrgencyLevel];
  'update:showConsumed': [value: boolean];
  'update:searchQuery': [value: string];
}>();

const zoneTabs: Array<{ id: 'all' | StorageZone; label: string }> = [
  { id: 'all', label: 'All Zones' },
  { id: 'fridge', label: 'Fridge' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'pantry', label: 'Pantry' }
];

const urgencyPills: Array<{ id: 'all' | UrgencyLevel; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'expired', label: 'Expired' },
  { id: 'expiring_soon', label: 'Expiring in 48h' },
  { id: 'fresh', label: 'Fresh' }
];
</script>

<template>
  <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <!-- Storage zone tabs -->
      <div class="flex flex-wrap gap-2" role="tablist" aria-label="Storage zone filter">
        <button
          v-for="tab in zoneTabs"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="selectedZone === tab.id"
          :data-testid="`zone-filter-${tab.id}`"
          class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition"
          :class="
            selectedZone === tab.id
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          "
          @click="$emit('update:selectedZone', tab.id)"
        >
          <span>{{ tab.label }}</span>
          <span
            class="rounded-full px-1.5 py-0.5 text-xs"
            :class="
              selectedZone === tab.id
                ? 'bg-emerald-700 text-emerald-50'
                : 'bg-white text-slate-600'
            "
          >
            {{ tab.id === 'all' ? totalActive : zoneCounts[tab.id] }}
          </span>
        </button>
      </div>

      <!-- Search + Consumed toggle -->
      <div class="flex flex-wrap items-center gap-3">
        <input
          :value="searchQuery"
          type="search"
          data-testid="search-input"
          placeholder="Search name, brand, barcode..."
          class="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 sm:w-56"
          @input="$emit('update:searchQuery', ($event.target as HTMLInputElement).value)"
        />
        <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
          <input
            :checked="showConsumed"
            type="checkbox"
            data-testid="show-consumed-toggle"
            class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            @change="$emit('update:showConsumed', ($event.target as HTMLInputElement).checked)"
          />
          <span>Show consumed</span>
        </label>
      </div>
    </div>

    <!-- Urgency pills -->
    <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
      <span class="text-xs font-medium text-slate-500">Urgency:</span>
      <button
        v-for="pill in urgencyPills"
        :key="pill.id"
        type="button"
        :data-testid="`urgency-filter-${pill.id}`"
        class="rounded-full px-2.5 py-1 text-xs font-medium transition"
        :class="
          selectedUrgency === pill.id
            ? 'bg-slate-900 text-white'
            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
        "
        @click="$emit('update:selectedUrgency', pill.id)"
      >
        {{ pill.label }}
      </button>
    </div>
  </section>
</template>
