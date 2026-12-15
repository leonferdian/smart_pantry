<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import {
  CATEGORY_LIST,
  CATEGORY_PRESETS,
  calculateDefaultExpiry
} from '@smart-pantry/shared/domain';
import {
  createPantryItemSchema,
  type CreatePantryItemInput,
  type PantryAttributes,
  type PantryCategory,
  type StorageZone
} from '@smart-pantry/shared/schemas';
import { pantryApi } from '../services/api';

const props = defineProps<{
  open: boolean;
  userId: string;
  submitting?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  submit: [payload: Omit<CreatePantryItemInput, 'userId'>];
}>();

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateInputToEndOfDayIso(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return dateStr;
  }
  const [y, m, d] = parts as [number, number, number];
  // Use local end-of-day so N-day shelf life presets produce accurate countdowns across timezones.
  return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
}

const form = reactive({
  name: '',
  barcode: '',
  category: 'milk_dairy' as PantryCategory,
  storageZone: 'fridge' as StorageZone,
  expiresAtDate: toDateInputValue(calculateDefaultExpiry('milk_dairy')),
  brand: '',
  measurement: ''
});

const customAttributes = ref<Array<{ key: string; value: string }>>([]);
const lookingUpBarcode = ref(false);
const barcodeFeedback = ref<{ type: 'success' | 'fallback'; text: string } | null>(null);
const validationError = ref<string | null>(null);

const activePreset = computed(() => CATEGORY_PRESETS[form.category]);

function applyCategoryPreset(category: PantryCategory): void {
  const preset = CATEGORY_PRESETS[category];
  form.storageZone = preset.defaultStorageZone;
  form.expiresAtDate = toDateInputValue(calculateDefaultExpiry(category));
}

function resetForm(): void {
  form.name = '';
  form.barcode = '';
  form.category = 'milk_dairy';
  form.brand = '';
  form.measurement = '';
  customAttributes.value = [];
  barcodeFeedback.value = null;
  validationError.value = null;
  applyCategoryPreset('milk_dairy');
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetForm();
    }
  }
);

function onCategoryChange(event: Event): void {
  const category = (event.target as HTMLSelectElement).value as PantryCategory;
  form.category = category;
  applyCategoryPreset(category);
}

function addCustomAttributeRow(): void {
  customAttributes.value.push({ key: '', value: '' });
}

function removeCustomAttributeRow(index: number): void {
  customAttributes.value.splice(index, 1);
}

async function handleBarcodeLookup(): Promise<void> {
  const code = form.barcode.trim();
  if (!code) {
    barcodeFeedback.value = {
      type: 'fallback',
      text: 'Enter a barcode first, or fill in the item details manually.'
    };
    return;
  }

  lookingUpBarcode.value = true;
  barcodeFeedback.value = null;

  try {
    const result = await pantryApi.lookupBarcode(code);
    if (result.found && result.product) {
      form.name = result.product.name;
      form.category = result.product.category;
      applyCategoryPreset(result.product.category);
      form.storageZone = result.product.suggestedStorageZone;

      const attrs = result.product.attributes;
      form.brand = attrs.brand ? String(attrs.brand) : '';
      form.measurement = attrs.volume
        ? String(attrs.volume)
        : attrs.weight
          ? String(attrs.weight)
          : attrs.quantity
            ? String(attrs.quantity)
            : '';

      barcodeFeedback.value = {
        type: 'success',
        text: `Matched "${result.product.name}" via OpenFoodFacts.`
      };
    } else {
      barcodeFeedback.value = {
        type: 'fallback',
        text: result.offline
          ? 'OpenFoodFacts is unreachable right now (offline fallback). Enter item details manually.'
          : `Barcode ${code} was not found in OpenFoodFacts. You can enter the details manually.`
      };
    }
  } catch {
    barcodeFeedback.value = {
      type: 'fallback',
      text: 'Barcode lookup unavailable offline. Enter item details manually.'
    };
  } finally {
    lookingUpBarcode.value = false;
  }
}

function handleSubmit(): void {
  validationError.value = null;

  const attributes: PantryAttributes = {};
  if (form.brand.trim()) {
    attributes.brand = form.brand.trim();
  }
  if (form.measurement.trim()) {
    const val = form.measurement.trim();
    if (/\b(l|ml|fl oz)\b/i.test(val)) {
      attributes.volume = val;
    } else {
      attributes.weight = val;
    }
  }
  for (const pair of customAttributes.value) {
    const k = pair.key.trim();
    const v = pair.value.trim();
    if (k && v) {
      const asNum = Number(v);
      attributes[k] = !Number.isNaN(asNum) && v !== '' ? asNum : v;
    }
  }

  const candidate: Omit<CreatePantryItemInput, 'userId'> = {
    name: form.name.trim(),
    category: form.category,
    barcode: form.barcode.trim() || null,
    storageZone: form.storageZone,
    status: 'sealed',
    expiresAt: dateInputToEndOfDayIso(form.expiresAtDate),
    attributes
  };

  const check = createPantryItemSchema.safeParse({
    ...candidate,
    userId: props.userId
  });

  if (!check.success) {
    validationError.value = check.error.issues[0]?.message ?? 'Please check the form fields.';
    return;
  }

  emit('submit', candidate);
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    aria-labelledby="quick-add-title"
  >
    <div class="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
      <div class="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h2 id="quick-add-title" class="text-lg font-bold text-slate-900">
            Quick-Add Grocery Item
          </h2>
          <p class="text-xs text-slate-500">
            Scan or look up a barcode, or pick a category preset to auto-calculate shelf life.
          </p>
        </div>
        <button
          type="button"
          data-testid="close-add-modal-btn"
          class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          aria-label="Close modal"
          @click="$emit('close')"
        >
          ✕
        </button>
      </div>

      <form class="mt-4 space-y-4" @submit.prevent="handleSubmit">
        <!-- Barcode Lookup -->
        <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <label for="barcode-input" class="block text-xs font-semibold text-slate-700">
            Barcode Lookup (OpenFoodFacts + offline fallback)
          </label>
          <div class="mt-1.5 flex gap-2">
            <input
              id="barcode-input"
              v-model="form.barcode"
              type="text"
              data-testid="barcode-input"
              placeholder="e.g. 3017620422003"
              class="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <button
              type="button"
              data-testid="barcode-lookup-btn"
              :disabled="lookingUpBarcode"
              class="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-900 disabled:opacity-50"
              @click="handleBarcodeLookup"
            >
              {{ lookingUpBarcode ? 'Looking up...' : 'Lookup' }}
            </button>
          </div>
          <p
            v-if="barcodeFeedback"
            data-testid="barcode-feedback"
            class="mt-2 rounded-md px-2.5 py-1.5 text-xs"
            :class="
              barcodeFeedback.type === 'success'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            "
          >
            {{ barcodeFeedback.text }}
          </p>
        </div>

        <!-- Category Preset -->
        <div>
          <label for="category-select" class="block text-xs font-semibold text-slate-700">
            Category Preset
          </label>
          <select
            id="category-select"
            :value="form.category"
            data-testid="category-select"
            class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            @change="onCategoryChange"
          >
            <option v-for="cat in CATEGORY_LIST" :key="cat.id" :value="cat.id">
              {{ cat.label }} ({{ cat.defaultSealedShelfLifeDays }}d sealed · {{ cat.openedShelfLifeDays }}d opened)
            </option>
          </select>
          <p class="mt-1 text-xs text-slate-500">
            Auto-calculates {{ activePreset.defaultSealedShelfLifeDays }}d sealed shelf life; drops to
            {{ activePreset.openedShelfLifeDays }}d once opened (never extends printed expiry).
          </p>
        </div>

        <!-- Name -->
        <div>
          <label for="item-name-input" class="block text-xs font-semibold text-slate-700">
            Item Name *
          </label>
          <input
            id="item-name-input"
            v-model="form.name"
            type="text"
            required
            data-testid="item-name-input"
            placeholder="e.g. Whole Organic Milk"
            class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
        </div>

        <!-- Storage Zone & Expires At -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label for="zone-select" class="block text-xs font-semibold text-slate-700">
              Storage Zone *
            </label>
            <select
              id="zone-select"
              v-model="form.storageZone"
              data-testid="zone-select"
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="fridge">Fridge</option>
              <option value="freezer">Freezer</option>
              <option value="pantry">Pantry</option>
            </select>
          </div>

          <div>
            <label for="expires-at-input" class="block text-xs font-semibold text-slate-700">
              Expires On *
            </label>
            <input
              id="expires-at-input"
              v-model="form.expiresAtDate"
              type="date"
              required
              data-testid="expires-at-input"
              class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </div>

        <!-- Polymorphic Attributes -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label for="brand-input" class="block text-xs font-semibold text-slate-700">
              Brand (optional)
            </label>
            <input
              id="brand-input"
              v-model="form.brand"
              type="text"
              data-testid="brand-input"
              placeholder="e.g. Horizon Organic"
              class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label for="measurement-input" class="block text-xs font-semibold text-slate-700">
              Weight / Volume (optional)
            </label>
            <input
              id="measurement-input"
              v-model="form.measurement"
              type="text"
              data-testid="measurement-input"
              placeholder="e.g. 1 L or 500 g"
              class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-slate-700">Extra Attributes</span>
            <button
              type="button"
              class="text-xs font-medium text-emerald-700 hover:underline"
              @click="addCustomAttributeRow"
            >
              + Add attribute
            </button>
          </div>
          <div v-for="(pair, idx) in customAttributes" :key="idx" class="mt-2 flex gap-2">
            <input
              v-model="pair.key"
              type="text"
              placeholder="Key (e.g. fatPercent)"
              class="w-1/2 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
            />
            <input
              v-model="pair.value"
              type="text"
              placeholder="Value"
              class="w-1/2 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
            />
            <button
              type="button"
              class="rounded-lg border border-slate-200 px-2 text-xs text-slate-500 hover:bg-slate-100"
              @click="removeCustomAttributeRow(idx)"
            >
              ✕
            </button>
          </div>
        </div>

        <p
          v-if="validationError"
          data-testid="form-validation-error"
          class="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {{ validationError }}
        </p>

        <div class="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            class="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            @click="$emit('close')"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="submit-item-btn"
            :disabled="submitting"
            class="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {{ submitting ? 'Saving...' : 'Save Item' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
