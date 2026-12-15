<script setup lang="ts">
import type { UrgencyLevel } from '@smart-pantry/shared/schemas';

defineProps<{
  totalActive: number;
  expired: number;
  expiringSoon: number;
  fresh: number;
  selectedUrgency: 'all' | UrgencyLevel;
}>();

defineEmits<{
  selectUrgency: [urgency: 'all' | UrgencyLevel];
}>();
</script>

<template>
  <section aria-label="Pantry summary" class="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
    <button
      type="button"
      class="rounded-xl border p-4 text-left transition"
      :class="
        selectedUrgency === 'all'
          ? 'border-slate-400 bg-white shadow-sm ring-1 ring-slate-300'
          : 'border-slate-200 bg-white hover:border-slate-300'
      "
      @click="$emit('selectUrgency', 'all')"
    >
      <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Active Items</p>
      <p class="mt-1 text-2xl font-bold text-slate-900">{{ totalActive }}</p>
    </button>

    <button
      type="button"
      class="rounded-xl border p-4 text-left transition"
      :class="
        selectedUrgency === 'expired'
          ? 'border-rose-400 bg-rose-50/70 shadow-sm ring-1 ring-rose-300'
          : 'border-slate-200 bg-white hover:border-rose-200'
      "
      @click="$emit('selectUrgency', selectedUrgency === 'expired' ? 'all' : 'expired')"
    >
      <p class="text-xs font-medium uppercase tracking-wide text-rose-700">Expired</p>
      <p class="mt-1 text-2xl font-bold text-rose-700">{{ expired }}</p>
    </button>

    <button
      type="button"
      class="rounded-xl border p-4 text-left transition"
      :class="
        selectedUrgency === 'expiring_soon'
          ? 'border-amber-400 bg-amber-50/70 shadow-sm ring-1 ring-amber-300'
          : 'border-slate-200 bg-white hover:border-amber-200'
      "
      @click="$emit('selectUrgency', selectedUrgency === 'expiring_soon' ? 'all' : 'expiring_soon')"
    >
      <p class="text-xs font-medium uppercase tracking-wide text-amber-700">Expiring in 48h</p>
      <p class="mt-1 text-2xl font-bold text-amber-700">{{ expiringSoon }}</p>
    </button>

    <button
      type="button"
      class="rounded-xl border p-4 text-left transition"
      :class="
        selectedUrgency === 'fresh'
          ? 'border-emerald-400 bg-emerald-50/70 shadow-sm ring-1 ring-emerald-300'
          : 'border-slate-200 bg-white hover:border-emerald-200'
      "
      @click="$emit('selectUrgency', selectedUrgency === 'fresh' ? 'all' : 'fresh')"
    >
      <p class="text-xs font-medium uppercase tracking-wide text-emerald-700">Fresh</p>
      <p class="mt-1 text-2xl font-bold text-emerald-700">{{ fresh }}</p>
    </button>
  </section>
</template>
