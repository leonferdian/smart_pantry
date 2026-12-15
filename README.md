# Smart Pantry & Expiry Tracker

Production-ready PWA for tracking household groceries, managing opened-package shelf life, and preventing food spoilage.

## Frontend Preview

![Smart Pantry Frontend Preview](./docs/frontend-preview.png)

## Architecture

- **`/shared` (`@smart-pantry/shared`)** — Pure TypeScript domain rules (category presets, opened shelf-life recalculation, `purgeAt` TTL calculation, urgency/countdown helpers) and shared Zod schemas (`/shared/schemas.ts`).
- **`/server` (`@smart-pantry/server`)** — Node.js + Fastify + TypeScript REST API using the official `mongodb` Node driver (no Mongoose) with compound index `{ userId: 1, expiresAt: 1 }` and native TTL index `{ purgeAt: 1 }` (`expireAfterSeconds: 0`), plus OpenFoodFacts v2 barcode lookup with graceful offline/unfound fallback.
- **`/client` (`@smart-pantry/client`)** — Vue 3 (`<script setup lang="ts">`), Vite, `vite-plugin-pwa`, Pinia, and Tailwind CSS dashboard with offline caching, storage zone filters, urgency badges (`Expired`, `Expiring in 48h`, `Fresh`), and Quick-Add modal.
- **`/e2e`** — Playwright end-to-end tests running against the built client and an in-memory MongoDB Fastify test server.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment configuration (for production MongoDB):
   ```bash
   cp .env.example .env
   ```
3. Run development servers:
   ```bash
   npm run dev:server
   npm run dev:client
   ```

## Scripts

- `npm run lint` — Run ESLint across all workspaces
- `npm run typecheck` — Strict TypeScript & `vue-tsc` checks across `shared`, `server`, and `client`
- `npm test` — Run all Vitest unit and `mongodb-memory-server` integration tests
- `npm run build` — Build `shared`, `server`, and `client` (including PWA service worker & manifest)
- `npm run test:e2e` — Run Playwright E2E suite against the built application
