import type { FastifyInstance } from 'fastify';
import { barcodeParamsSchema } from '@smart-pantry/shared/schemas';
import type { BarcodeLookupService } from '../services/openFoodFacts.js';

export async function registerBarcodeRoutes(
  app: FastifyInstance,
  barcodeService: BarcodeLookupService
): Promise<void> {
  app.get('/api/barcode/:code', async (request) => {
    const { code } = barcodeParamsSchema.parse(request.params);
    return barcodeService.lookup(code);
  });
}
