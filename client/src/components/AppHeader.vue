<script setup lang="ts">
defineProps<{
  isOnline: boolean;
  usingCachedData: boolean;
}>();

defineEmits<{
  openAdd: [];
}>();
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
    <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
      <div class="flex items-center gap-3">
        <div
          class="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm"
          aria-hidden="true"
        >
          <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M5 7a2 2 0 012-2h10a2 2 0 012 2v11a2 2 0 01-2 2H7a2 2 0 01-2-2V7z"
            />
            <path stroke-linecap="round" stroke-linejoin="round" d="M8 10h8M8 14h5" />
          </svg>
        </div>
        <div>
          <h1 class="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            Smart Pantry
          </h1>
          <p class="text-xs text-slate-500">
            Household expiry &amp; spoilage tracker
          </p>
        </div>
      </div>

      <div class="flex items-center gap-3">
        <span
          class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
          :class="
            isOnline && !usingCachedData
              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
              : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
          "
        >
          <span
            class="h-2 w-2 rounded-full"
            :class="isOnline && !usingCachedData ? 'bg-emerald-500' : 'bg-amber-500'"
          />
          {{ !isOnline ? 'Offline Mode' : usingCachedData ? 'Cached View' : 'Synced' }}
        </span>

        <button
          type="button"
          data-testid="open-add-modal-btn"
          class="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
          @click="$emit('openAdd')"
        >
          <span aria-hidden="true">+</span>
          <span>Add Item</span>
        </button>
      </div>
    </div>
  </header>
</template>
