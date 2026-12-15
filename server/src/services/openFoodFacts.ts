import { CATEGORY_PRESETS } from '@smart-pantry/shared/domain';
import type {
  BarcodeLookupResponse,
  PantryAttributes,
  PantryCategory
} from '@smart-pantry/shared/schemas';

export interface BarcodeLookupService {
  lookup(barcode: string): Promise<BarcodeLookupResponse>;
}

interface OpenFoodFactsApiResponse {
  status?: number;
  product?: {
    product_name?: string;
    brands?: string;
    quantity?: string;
    categories_tags?: string[];
    image_front_small_url?: string;
  };
}

function inferCategoryFromTags(tags: string[] | undefined): PantryCategory {
  if (!tags || tags.length === 0) {
    return 'other';
  }
  const joined = tags.join(' ').toLowerCase();

  if (joined.includes('milk') || joined.includes('dairy') || joined.includes('yogurt') || joined.includes('cheese')) {
    return 'milk_dairy';
  }
  if (joined.includes('frozen')) {
    return 'frozen_meals';
  }
  if (joined.includes('seafood') || joined.includes('fish') || joined.includes('salmon') || joined.includes('shrimp')) {
    return 'seafood';
  }
  if (joined.includes('meat') || joined.includes('poultry') || joined.includes('chicken') || joined.includes('beef')) {
    return 'meat_poultry';
  }
  if (joined.includes('egg')) {
    return 'eggs';
  }
  if (joined.includes('bread') || joined.includes('bakery') || joined.includes('pastry')) {
    return 'bread_bakery';
  }
  if (joined.includes('sauce') || joined.includes('condiment') || joined.includes('ketchup') || joined.includes('mayo')) {
    return 'sauces_condiments';
  }
  if (joined.includes('beverage') || joined.includes('juice') || joined.includes('drink') || joined.includes('soda')) {
    return 'beverages';
  }
  if (joined.includes('fruit') || joined.includes('vegetable') || joined.includes('produce') || joined.includes('salad')) {
    return 'produce';
  }
  if (joined.includes('pasta') || joined.includes('rice') || joined.includes('cereal') || joined.includes('flour') || joined.includes('dry')) {
    return 'pantry_dry';
  }
  return 'other';
}

function parseAttributes(product: NonNullable<OpenFoodFactsApiResponse['product']>): PantryAttributes {
  const attributes: PantryAttributes = {};
  const brand = product.brands?.split(',')[0]?.trim();
  if (brand) {
    attributes.brand = brand;
  }

  const quantity = product.quantity?.trim();
  if (quantity) {
    const lower = quantity.toLowerCase();
    if (/\b(ml|l|cl|dl|fl oz)\b/.test(lower) || /\d\s*(ml|l)\b/.test(lower)) {
      attributes.volume = quantity;
    } else if (/\b(g|kg|oz|lb|lbs)\b/.test(lower) || /\d\s*(g|kg)\b/.test(lower)) {
      attributes.weight = quantity;
    } else {
      attributes.quantity = quantity;
    }
  }

  return attributes;
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

export function createOpenFoodFactsService(
  fetchFn: FetchLike = fetch,
  timeoutMs = 4000
): BarcodeLookupService {
  return {
    async lookup(barcode: string): Promise<BarcodeLookupResponse> {
      const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
        barcode
      )}.json?fields=product_name,brands,quantity,categories_tags,image_front_small_url`;

      try {
        const response = await fetchFn(url, {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'SmartPantryPWA/1.0'
          },
          signal: AbortSignal.timeout(timeoutMs)
        });

        if (response.status === 404) {
          return {
            found: false,
            source: 'fallback',
            offline: false,
            barcode,
            product: null
          };
        }

        if (!response.ok) {
          return {
            found: false,
            source: 'fallback',
            offline: true,
            barcode,
            product: null
          };
        }

        const payload = (await response.json()) as OpenFoodFactsApiResponse;
        const product = payload.product;
        const productName = product?.product_name?.trim();

        if (payload.status !== 1 || !product || !productName) {
          return {
            found: false,
            source: 'fallback',
            offline: false,
            barcode,
            product: null
          };
        }

        const category = inferCategoryFromTags(product.categories_tags);
        const preset = CATEGORY_PRESETS[category];

        return {
          found: true,
          source: 'openfoodfacts',
          offline: false,
          barcode,
          product: {
            name: productName,
            barcode,
            category,
            suggestedStorageZone: preset.defaultStorageZone,
            attributes: parseAttributes(product),
            imageUrl: product.image_front_small_url?.trim() || null
          }
        };
      } catch {
        return {
          found: false,
          source: 'fallback',
          offline: true,
          barcode,
          product: null
        };
      }
    }
  };
}
