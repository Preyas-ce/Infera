import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createApp } from './createApp.js';

dotenv.config();

const app = createApp({ expressApp: express() });

// Start a local HTTP listener only when run directly outside Vercel Functions.
// When deployed on Vercel, the platform imports this default export directly.
const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (!process.env.VERCEL && isDirectRun) {
  const PORT = Number(process.env.PORT) || 5000;
  app.listen(PORT, () => {
    console.log(`Infera server listening on http://localhost:${PORT}`);
  });
}

export default app;
