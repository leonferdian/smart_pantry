import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { ZodError } from 'zod';
import { PantryRepository } from './db/pantryRepository.js';
import { registerBarcodeRoutes } from './routes/barcode.js';
import { registerHealthRoutes } from './routes/health.js';
import { HttpError, registerPantryRoutes } from './routes/pantry.js';
import {
  createOpenFoodFactsService,
  type BarcodeLookupService
} from './services/openFoodFacts.js';

export interface BuildAppOptions {
  pantryRepository: PantryRepository;
  barcodeService?: BarcodeLookupService;
  corsOrigin?: string;
  logger?: boolean;
  registerTestRoutes?: (app: FastifyInstance) => Promise<void>;
}

export async function buildApp(
  options: BuildAppOptions
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? false
  });

  await app.register(cors, {
    origin: options.corsOrigin === '*' || !options.corsOrigin ? true : options.corsOrigin
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Request validation failed',
        details: error.flatten()
      });
    }

    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({
        error: error.name,
        message: error.message
      });
    }

    const fastifyErr = error as FastifyError;
    if (fastifyErr.statusCode === 400 || fastifyErr.validation) {
      return reply.code(400).send({
        error: 'BadRequest',
        message: fastifyErr.message
      });
    }

    app.log.error(error);
    return reply.code(500).send({
      error: 'InternalServerError',
      message: 'An unexpected error occurred'
    });
  });

  const barcodeService = options.barcodeService ?? createOpenFoodFactsService();

  await registerHealthRoutes(app);
  await registerPantryRoutes(app, options.pantryRepository);
  await registerBarcodeRoutes(app, barcodeService);

  if (options.registerTestRoutes) {
    await options.registerTestRoutes(app);
  }

  return app;
}
