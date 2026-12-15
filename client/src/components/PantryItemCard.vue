<script setup lang="ts">
import { computed } from 'vue';
import {
  CATEGORY_PRESETS,
  formatCountdown,
  getExpiryUrgency,
  getUrgencyLabel
} from '@smart-pantry/shared/domain';
import type { PantryItemDTO } from '@smart-pantry/shared/schemas';

const props = defineProps<{
  item: PantryItemDTO;
  busy?: boolean;
}>();

defineEmits<{
  markOpened: [id: string];
  markConsumed: [id: string];
  delete: [id: string];
}>();

const urgency = computed(() => getExpiryUrgency(props.item.expiresAt));
const urgencyLabel = computed(() => getUrgencyLabel(urgency.value));
const countdown = computed(() => formatCountdown(props.item.expiresAt));
const categoryPreset = computed(() => CATEGORY_PRESETS[props.item.category]);

const urgencyBadgeClass = computed(() => {
  const styles = {
    expired: 'bg-rose-100 text-rose-800 ring-1 ring-rose-300',
    expiring_soon: 'bg-amber-100 text-amber-800 ring-1 ring-amber-300',
    fresh: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300'
  } as const;
  return styles[urgency.value];
});

const statusBadgeClass = computed(() => {
  const styles = {
    sealed: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
    opened: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200',
    consumed: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
  } as const;
  return styles[props.item.status];
});

const zoneLabel = computed(() => {
  const labels = {
    fridge: 'Fridge',
    freezer: 'Freezer',
    pantry: 'Pantry'
  } as const;
  return labels[props.item.storageZone];
});

const attributeEntries = computed(() => Object.entries(props.item.attributes ?? {}));

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}
</script>

<template>
  <article
    data-testid="pantry-item-card"
    :data-item-name="item.name"
    :data-storage-zone="item.storageZone"
    :data-status="item.status"
    class="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md"
    :class="{ 'opacity-70': item.status === 'consumed' }"
  >
    <div>
      <!-- Top badges row -->
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            data-testid="urgency-badge"
            class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
            :class="urgencyBadgeClass"
          >
            {{ urgencyLabel }}
          </span>
          <span
            data-testid="countdown-badge"
            class="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700"
          >
            {{ countdown }}
          </span>
        </div>

        <span
          data-testid="status-badge"
          class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize"
          :class="statusBadgeClass"
        >
          {{ item.status }}
        </span>
      </div>

      <!-- Title & Category / Zone -->
      <h3 class="mt-3 text-base font-bold text-slate-900">
        {{ item.name }}
      </h3>
      <p class="mt-0.5 text-xs text-slate-500">
        {{ categoryPreset.label }} · <span class="font-medium text-slate-700">{{ zoneLabel }}</span>
      </p>

      <!-- Expiry & Opened metadata -->
      <dl class="mt-3 space-y-1 text-xs text-slate-600">
        <div class="flex justify-between">
          <dt class="text-slate-500">Expires</dt>
          <dd class="font-medium text-slate-800">{{ formatDate(item.expiresAt) }}</dd>
        </div>
        <div v-if="item.openedAt" class="flex justify-between">
          <dt class="text-slate-500">Opened on</dt>
          <dd class="font-medium text-violet-700">{{ formatDate(item.openedAt) }}</dd>
        </div>
        <div v-if="item.barcode" class="flex justify-between">
          <dt class="text-slate-500">Barcode</dt>
          <dd class="font-mono text-slate-700">{{ item.barcode }}</dd>
        </div>
      </dl>

      <!-- Polymorphic attributes -->
      <div v-if="attributeEntries.length > 0" class="mt-3 flex flex-wrap gap-1.5">
        <span
          v-for="[key, val] in attributeEntries"
          :key="key"
          class="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
        >
          <span class="mr-1 font-medium text-slate-500">{{ key }}:</span>
          <span>{{ val }}</span>
        </span>
      </div>
    </div>

    <!-- Action buttons -->
    <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
      <button
        v-if="item.status === 'sealed'"
        type="button"
        data-testid="mark-opened-btn"
        :disabled="busy"
        :title="`Opening applies ${categoryPreset.openedShelfLifeDays}-day opened shelf-life limit`"
        class="flex-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-700 disabled:opacity-50"
        @click="$emit('markOpened', item.id)"
      >
        Mark Opened
      </button>

      <button
        v-if="item.status !== 'consumed'"
        type="button"
        data-testid="mark-consumed-btn"
        :disabled="busy"
        class="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
        @click="$emit('markConsumed', item.id)"
      >
        Mark Consumed
      </button>

      <button
        type="button"
        data-testid="delete-item-btn"
        :disabled="busy"
        class="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
        @click="$emit('delete', item.id)"
      >
        Delete
      </button>
    </div>
  </article>
</template>
