// Local / Altare production entry for the Astro Node server.
// Run `npm run build` first, then `npm start`.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

// Local `npm start` should pick up .env; on Altare the variables are already set
// in the process. Node's loadEnvFile does not overwrite existing variables.
if (existsSync('.env')) {
  try {
    process.loadEnvFile('.env');
  } catch {
    // A malformed .env should not stop the server from starting.
  }
}

process.env.HOST ||= '0.0.0.0';
process.env.PORT ||= '4321';

const entry = path.join(root, 'dist', 'server', 'entry.mjs');
if (!existsSync(entry)) {
  console.error('dist/server/entry.mjs not found. Run `npm run build` first.');
  process.exit(1);
}

await import(pathToFileURL(entry).href);
