import type {
  BarcodeLookupResponse,
  CreatePantryItemInput,
  PantryItemDTO,
  StorageZone,
  UpdatePantryItemInput
} from '@smart-pantry/shared/schemas';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers
    }
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const data = (await response.json()) as { message?: string };
      if (data.message) {
        message = data.message;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const pantryApi = {
  listItems(params: {
    userId: string;
    storageZone?: StorageZone;
    includeConsumed?: boolean;
  }): Promise<PantryItemDTO[]> {
    const query = new URLSearchParams({ userId: params.userId });
    if (params.storageZone) {
      query.set('storageZone', params.storageZone);
    }
    if (params.includeConsumed !== undefined) {
      query.set('includeConsumed', String(params.includeConsumed));
    }
    return requestJson<PantryItemDTO[]>(`/api/items?${query.toString()}`);
  },

  createItem(input: CreatePantryItemInput): Promise<PantryItemDTO> {
    return requestJson<PantryItemDTO>('/api/items', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  },

  updateItem(
    id: string,
    patch: UpdatePantryItemInput,
    userId?: string
  ): Promise<PantryItemDTO> {
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return requestJson<PantryItemDTO>(`/api/items/${encodeURIComponent(id)}${query}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
  },

  deleteItem(id: string, userId?: string): Promise<void> {
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return requestJson<void>(`/api/items/${encodeURIComponent(id)}${query}`, {
      method: 'DELETE'
    });
  },

  lookupBarcode(barcode: string): Promise<BarcodeLookupResponse> {
    return requestJson<BarcodeLookupResponse>(
      `/api/barcode/${encodeURIComponent(barcode)}`
    );
  }
};
